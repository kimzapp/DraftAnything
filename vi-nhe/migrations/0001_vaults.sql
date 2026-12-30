-- id: SHA-256 của token truy cập; data: sổ đã nén và mã hóa ở trình duyệt.
CREATE TABLE vaults (
  id TEXT PRIMARY KEY,
  rev TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
