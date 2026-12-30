-- Tài khoản chỉ là cách lấy lại mã đồng bộ bằng tên đăng nhập và mật khẩu. Mỗi sổ có tối đa một tài khoản.
-- auth: SHA-256 của token suy ra từ mật khẩu; wrapped: mã đồng bộ đã mã hóa bằng khóa suy ra từ mật khẩu.
CREATE TABLE accounts (
  vault TEXT PRIMARY KEY REFERENCES vaults(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  auth TEXT NOT NULL,
  wrapped TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
