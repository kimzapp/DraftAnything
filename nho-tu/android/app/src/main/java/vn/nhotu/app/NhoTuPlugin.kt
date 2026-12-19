package vn.nhotu.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.util.Base64InputStream
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

@CapacitorPlugin(name = "NhoTu")
class NhoTuPlugin : Plugin() {
    private val io = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private val choosing = AtomicBoolean(false)
    private lateinit var database: StudyDatabase
    private var speech: TextToSpeech? = null
    private var ready = false
    private var foreground = true
    private var destroyed = false
    private val waiting = mutableListOf<(TextToSpeech?) -> Unit>()
    private var speaking: Pair<String, PluginCall>? = null

    override fun load() {
        database = StudyDatabase(context.applicationContext)
        main.post {
            if (!destroyed) speech = TextToSpeech(context.applicationContext) { status ->
                main.post initialized@{
                    if (destroyed) return@initialized
                    ready = true
                    if (status != TextToSpeech.SUCCESS) {
                        speech?.shutdown()
                        speech = null
                    } else speech?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                        override fun onStart(id: String) = Unit
                        override fun onDone(id: String) { main.post { finishSpeech(id) } }
                        @Deprecated("Called on older engines")
                        override fun onError(id: String) { main.post { finishSpeech(id, true) } }
                    })
                    val callbacks = waiting.toList()
                    waiting.clear()
                    callbacks.forEach { it(speech) }
                }
            }
        }
    }

    @PluginMethod
    fun loadState(call: PluginCall) = runIO(call, "Không đọc được sổ từ trên thiết bị.") {
        val snapshot = database.read()
        val result = JSObject()
        if (snapshot == null) result.put("text", JSONObject.NULL)
        else {
            val patches = JSArray()
            snapshot.patches.forEach { patches.put(it) }
            result.put("text", snapshot.text).put("revision", snapshot.revision).put("patches", patches)
        }
        call.resolve(result)
    }

    @PluginMethod
    fun saveStudyPatch(call: PluginCall) = runIO(call, "Không lưu được lượt học. Hãy kiểm tra dung lượng thiết bị.") {
        database.saveStudyPatch(requireNotNull(call.getString("text")), requireNotNull(call.getInt("expectedRevision")))
        call.resolve()
    }

    @PluginMethod
    fun saveState(call: PluginCall) = runIO(call, "Không lưu được sổ từ. Hãy kiểm tra dung lượng thiết bị.") {
        val expected = requireNotNull(call.getInt("expectedRevision"))
        val version = requireNotNull(call.getInt("schemaVersion"))
        val text = requireNotNull(call.getString("text"))
        require(text.length <= StudyDatabase.MAX_JSON_BYTES)
        database.save(text.toByteArray(Charsets.UTF_8), expected, version)
        call.resolve()
    }

    @PluginMethod
    fun openDocument(call: PluginCall) {
        if (call.getString("kind") !in setOf("csv", "json")) {
            call.reject("Loại file chưa được hỗ trợ.")
            return
        }
        // Some document providers label CSV and JSON as generic text or binary.
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        launchPicker(call, intent, "onOpen")
    }

    @ActivityCallback
    private fun onOpen(call: PluginCall?, result: ActivityResult) {
        val uri = pickedUri(call, result) ?: return
        val request = requireNotNull(call)
        val limit = if (request.getString("kind") == "csv") 10 * 1024 * 1024 else StudyDatabase.MAX_JSON_BYTES
        runIO(request, "Không đọc được file. Hãy kiểm tra file và thử lại.") {
            val resolver = context.contentResolver
            val length = resolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
            if (length > limit) throw FileTooLarge(limit)
            val stream = resolver.openInputStream(uri) ?: error("Missing input stream")
            val output = ByteArrayOutputStream()
            stream.use { input -> GZIPOutputStream(output).use { copyBounded(input, it, limit) } }
            val text = "gzip:" + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
            request.resolve(JSObject().put("text", text))
        }
    }

    @PluginMethod
    fun saveDocument(call: PluginCall) {
        val name = call.getString("name")
        val mime = call.getString("mime")
        if (name.isNullOrBlank() || name.contains('/') || name.contains('\\') ||
            mime !in setOf("application/json", "text/csv", "text/plain")) {
            call.reject("Tên hoặc loại file không hợp lệ.")
            return
        }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(mime).putExtra(Intent.EXTRA_TITLE, name).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        launchPicker(call, intent, "onSave")
    }

    @ActivityCallback
    private fun onSave(call: PluginCall?, result: ActivityResult) {
        val uri = pickedUri(call, result) ?: return
        val request = requireNotNull(call)
        runIO(request, "Không ghi được file ở vị trí đã chọn.") {
            val text = requireNotNull(request.getString("text"))
            val stream = context.contentResolver.openOutputStream(uri, "wt") ?: error("Missing output stream")
            if (text.startsWith("gzip:")) {
                stream.use { target ->
                    val base64 = Base64InputStream(text.substring(5).byteInputStream(Charsets.US_ASCII), Base64.NO_WRAP)
                    GZIPInputStream(base64).use { copyBounded(it, target, StudyDatabase.MAX_JSON_BYTES) }
                }
            } else stream.bufferedWriter(Charsets.UTF_8).use { it.write(text) }
            request.resolve(JSObject().put("canceled", false))
        }
    }

    @PluginMethod
    fun listVoices(call: PluginCall) = withSpeech {
        val voices = JSArray()
        it?.voices.orEmpty().filter { voice -> voice.locale.language == "en" }.sortedBy { voice -> voice.name }.forEach { voice ->
            voices.put(JSObject().put("voiceURI", voice.name).put("name", voice.name)
                .put("lang", voice.locale.toLanguageTag()).put("localService", !voice.isNetworkConnectionRequired))
        }
        call.resolve(JSObject().put("voices", voices))
    }

    @PluginMethod
    fun speak(call: PluginCall) = withSpeech { engine ->
        val text = call.getString("text").orEmpty()
        if (!foreground || engine == null || text.isBlank() || text.length > TextToSpeech.getMaxSpeechInputLength()) {
            call.reject("Giọng đọc tiếng Anh chưa khả dụng. Bạn có thể tiếp tục học bằng chữ.")
        } else {
            val voices = engine.voices.orEmpty().filter { it.locale.language == "en" }
            val voice = voices.find { it.name == call.getString("voice") }
                ?: voices.find { !it.isNetworkConnectionRequired } ?: voices.firstOrNull()
            if (voice == null || engine.setVoice(voice) != TextToSpeech.SUCCESS) {
                call.reject("Chưa có giọng tiếng Anh. Hãy kiểm tra cài đặt giọng đọc Android.")
            } else {
                engine.setSpeechRate(0.88f)
                stopCurrentSpeech()
                val id = UUID.randomUUID().toString()
                speaking = id to call
                if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) finishSpeech(id, true)
            }
        }
    }

    @PluginMethod
    fun stopSpeech(call: PluginCall) {
        main.post { stopCurrentSpeech(); call.resolve() }
    }

    @PluginMethod
    fun openSpeechSettings(call: PluginCall) {
        main.post {
            try {
                activity.startActivity(Intent("com.android.settings.TTS_SETTINGS"))
                call.resolve()
            } catch (_: Exception) {
                call.reject("Hãy tìm mục chuyển văn bản thành giọng nói trong Cài đặt Android.")
            }
        }
    }

    override fun handleOnPause() {
        foreground = false
        stopCurrentSpeech()
    }

    override fun handleOnResume() {
        foreground = true
    }

    override fun handleOnDestroy() {
        destroyed = true
        waiting.clear()
        stopCurrentSpeech()
        speech?.shutdown()
        io.execute { database.close() }
        io.shutdown()
    }

    private fun withSpeech(callback: (TextToSpeech?) -> Unit) {
        main.post { if (ready || destroyed) callback(speech) else waiting.add(callback) }
    }

    private fun stopCurrentSpeech() {
        speaking?.second?.resolve()
        speaking = null
        speech?.stop()
    }

    private fun finishSpeech(id: String, failed: Boolean = false) {
        val (currentId, call) = speaking ?: return
        if (currentId != id) return
        speaking = null
        if (failed) call.reject("Giọng đọc chưa khả dụng. Hãy thử giọng khác.") else call.resolve()
    }

    private fun launchPicker(call: PluginCall, intent: Intent, callback: String) {
        if (!choosing.compareAndSet(false, true)) {
            call.reject("Hãy đóng trình chọn file đang mở.")
            return
        }
        main.post {
            try {
                startActivityForResult(call, intent, callback)
            } catch (_: Exception) {
                choosing.set(false)
                call.reject("Không mở được trình chọn file Android.")
            }
        }
    }

    private fun pickedUri(call: PluginCall?, result: ActivityResult): Uri? {
        choosing.set(false)
        if (call == null) return null
        if (result.resultCode != Activity.RESULT_OK) {
            call.resolve(JSObject().put("canceled", true))
            return null
        }
        val uri = result.data?.data
        if (uri?.scheme == "content") return uri
        call.reject("Trình chọn file không trả về file có thể truy cập.")
        return null
    }

    private fun runIO(call: PluginCall, message: String, action: () -> Unit) {
        try {
            io.execute {
                try { action() }
                catch (_: StudyDatabase.Conflict) { call.reject("Sổ đã thay đổi. Hãy mở lại ứng dụng trước khi lưu.", "REVISION_CONFLICT") }
                catch (error: FileTooLarge) { call.reject("File tối đa ${error.limit / (1024 * 1024)} MB.") }
                catch (_: Exception) { call.reject(message) }
            }
        } catch (_: RejectedExecutionException) {
            call.reject("Ứng dụng đang đóng. Hãy thử lại sau khi mở sổ.")
        }
    }

    private fun copyBounded(input: InputStream, output: OutputStream, limit: Int) {
        val buffer = ByteArray(32 * 1024)
        var remaining = limit
        while (true) {
            val size = input.read(buffer)
            if (size == -1) return
            if (size > remaining) throw FileTooLarge(limit)
            output.write(buffer, 0, size)
            remaining -= size
        }
    }

    private class FileTooLarge(val limit: Int) : IllegalArgumentException()
}
