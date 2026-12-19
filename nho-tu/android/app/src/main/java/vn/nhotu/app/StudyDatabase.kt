package vn.nhotu.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

internal class StudyDatabase(context: Context, name: String = "nho-tu.db") : SQLiteOpenHelper(context, name, null, 2) {
    class Conflict : IllegalStateException()
    data class Snapshot(val text: String, val revision: Int, val patches: List<String>)

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE app_state (id TEXT PRIMARY KEY CHECK(id = 'main'), revision INTEGER NOT NULL, schema_version INTEGER NOT NULL, byte_count INTEGER NOT NULL)")
        // Small BLOBs let Android read a large snapshot without exceeding CursorWindow's row limit.
        db.execSQL("CREATE TABLE state_payload (part INTEGER PRIMARY KEY, payload BLOB NOT NULL)")
        createPatchTable(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        check(oldVersion == 1 && newVersion == 2)
        createPatchTable(db)
    }

    private fun createPatchTable(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE study_patches (revision INTEGER PRIMARY KEY, payload TEXT NOT NULL)")
    }

    fun load(): String? = read()?.text

    fun read(): Snapshot? {
        val db = readableDatabase
        db.beginTransactionNonExclusive()
        try {
            val (length, revision) = db.rawQuery("SELECT byte_count, revision FROM app_state WHERE id = 'main'", null).use {
                if (it.moveToFirst()) it.getInt(0) to it.getInt(1) else return null
            }
            check(length in 1..MAX_JSON_BYTES) { "Invalid snapshot length" }
            val bytes = ByteArray(length)
            var offset = 0
            db.rawQuery("SELECT part, payload FROM state_payload ORDER BY part", null).use {
                var part = 0
                while (it.moveToNext()) {
                    check(it.getInt(0) == part++) { "Missing snapshot part" }
                    val chunk = it.getBlob(1)
                    check(chunk.size <= CHUNK_SIZE && chunk.size <= length - offset)
                    chunk.copyInto(bytes, offset)
                    offset += chunk.size
                }
            }
            check(offset == length) { "Incomplete snapshot" }
            val patches = db.rawQuery("SELECT payload FROM study_patches ORDER BY revision", null).use {
                buildList { while (it.moveToNext()) add(it.getString(0)) }
            }
            db.setTransactionSuccessful()
            return Snapshot(bytes.toString(Charsets.UTF_8), revision, patches)
        } finally {
            db.endTransaction()
        }
    }

    fun save(payload: ByteArray, expectedRevision: Int, schemaVersion: Int) {
        require(payload.size in 1..MAX_JSON_BYTES && expectedRevision in 0 until Int.MAX_VALUE && schemaVersion == 1)
        val db = writableDatabase
        db.beginTransaction()
        try {
            val current = db.rawQuery("SELECT revision FROM app_state WHERE id = 'main'", null).use {
                if (it.moveToFirst()) it.getInt(0) else 0
            }
            if (expectedRevision != current) throw Conflict()
            db.delete("state_payload", null, null)
            db.delete("study_patches", null, null)
            db.compileStatement("INSERT INTO state_payload(part, payload) VALUES (?, ?)").use { insert ->
                for (offset in payload.indices step CHUNK_SIZE) {
                    insert.bindLong(1, (offset / CHUNK_SIZE).toLong())
                    insert.bindBlob(2, payload.copyOfRange(offset, minOf(offset + CHUNK_SIZE, payload.size)))
                    insert.executeInsert()
                }
            }
            val metadata = ContentValues().apply {
                put("id", "main")
                put("revision", current + 1)
                put("schema_version", schemaVersion)
                put("byte_count", payload.size)
            }
            check(db.insertWithOnConflict("app_state", null, metadata, SQLiteDatabase.CONFLICT_REPLACE) != -1L)
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    fun saveStudyPatch(payload: String, expectedRevision: Int) {
        require(payload.length in 1..100_000 && expectedRevision in 1 until Int.MAX_VALUE)
        val db = writableDatabase
        db.beginTransaction()
        try {
            val meta = ContentValues().apply { put("revision", expectedRevision + 1) }
            if (db.update("app_state", meta, "id = 'main' AND revision = ?", arrayOf(expectedRevision.toString())) != 1) throw Conflict()
            val patch = ContentValues().apply {
                put("revision", expectedRevision + 1)
                put("payload", payload)
            }
            db.insertOrThrow("study_patches", null, patch)
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    companion object {
        const val MAX_JSON_BYTES = 256 * 1024 * 1024
        private const val CHUNK_SIZE = 128 * 1024
    }
}
