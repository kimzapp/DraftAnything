package vn.nhotu.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class StudyDatabaseTest {
    @Test
    fun largeUnicodeSnapshotSurvivesReopenAndStaleWrite() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val name = "test-${UUID.randomUUID()}.db"
        try {
            val payload = "{\"term\":\"${"đạt được /əˈtʃiːv/ 📖 ".repeat(110_000)}\"}"
            StudyDatabase(context, name).use { store ->
                assertNull(store.load())
                store.save(payload.toByteArray(Charsets.UTF_8), 0, 1)
            }
            StudyDatabase(context, name).use { store ->
                assertEquals(payload, store.load())
                assertThrows(StudyDatabase.Conflict::class.java) { store.save("{}".toByteArray(), 0, 1) }
                assertEquals(payload, store.load())
                store.saveStudyPatch("{\"revision\":2}", 1)
                assertThrows(StudyDatabase.Conflict::class.java) { store.saveStudyPatch("{}", 1) }
                assertEquals(listOf("{\"revision\":2}"), store.read()?.patches)
                store.save("{}".toByteArray(), 2, 1)
                assertEquals("{}", store.load())
                assertEquals(emptyList<String>(), store.read()?.patches)
            }
        } finally {
            context.deleteDatabase(name)
        }
    }
}
