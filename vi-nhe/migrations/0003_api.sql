-- Khóa API chỉ thêm được giao dịch. auth: SHA-256 của khóa; wrapped: khóa API đã mã hóa bằng khóa của sổ, để mọi thiết bị xem lại được.
CREATE TABLE api_keys (
  vault TEXT PRIMARY KEY REFERENCES vaults(id) ON DELETE CASCADE,
  auth TEXT NOT NULL UNIQUE,
  wrapped TEXT NOT NULL,
  created_at TEXT NOT NULL
);
-- Giao dịch gửi qua API, đã mã hóa, chờ app đưa vào sổ. Thu hồi khóa thì xóa luôn phần đang chờ.
CREATE TABLE inbox (
  id TEXT PRIMARY KEY,
  vault TEXT NOT NULL REFERENCES api_keys(vault) ON DELETE CASCADE,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX inbox_vault ON inbox (vault, created_at);
