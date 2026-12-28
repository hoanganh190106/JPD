const USERS_STORAGE_KEY = 'jpd_auth_users_v1';
const SESSION_STORAGE_KEY = 'jpd_auth_session_v1';

// Hàm băm nhẹ đồng bộ để không lưu mật khẩu dạng plain text trực tiếp trong localStorage
function hashPassword(password) {
  const salted = `jpd_salt_2026::${String(password)}`;
  let h1 = 0xdeadbeef ^ salted.length;
  let h2 = 0x41c6ce57 ^ salted.length;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export const DEFAULT_ADMIN_USERNAME = 'admin123';

const DEFAULT_ADMIN_USER = {
  username: DEFAULT_ADMIN_USERNAME,
  displayName: 'Admin',
  role: 'admin',
  passwordHash: hashPassword('admin123'),
  createdAt: '2026-01-01T00:00:00.000Z',
};

function loadUsers() {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const users = Array.isArray(list) ? list : [];
    const hasAdmin = users.some((u) => u.username === DEFAULT_ADMIN_USERNAME);
    if (!hasAdmin) {
      const withAdmin = [DEFAULT_ADMIN_USER, ...users];
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(withAdmin));
      return withAdmin;
    }
    return users;
  } catch {
    return [DEFAULT_ADMIN_USER];
  }
}

function saveUsers(users) {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // ignore storage errors
  }
}

export function getCurrentUser() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session || !session.username) return null;
    return session;
  } catch {
    return null;
  }
}

export function loginUser(usernameInput, passwordInput) {
  const username = String(usernameInput || '').trim();
  const password = String(passwordInput || '');

  if (!username || !password) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.' };
  }

  const users = loadUsers();
  const matched = users.find((u) => u.username.toLowerCase() === username.toLowerCase());
  if (!matched || matched.passwordHash !== hashPassword(password)) {
    return { ok: false, error: 'Sai tên tài khoản hoặc mật khẩu.' };
  }

  const session = {
    username: matched.username,
    displayName: matched.displayName || matched.username,
    role: matched.role || 'user',
    loginAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }

  return { ok: true, user: session };
}

export function registerUser(usernameInput, passwordInput, displayNameInput = '') {
  const username = String(usernameInput || '').trim();
  const password = String(passwordInput || '');
  const displayName = String(displayNameInput || '').trim() || username;

  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
    return {
      ok: false,
      error: 'Tài khoản gồm 3–32 ký tự chữ, số hoặc _ . - (không chứa khoảng trắng).',
    };
  }
  if (password.length < 4) {
    return { ok: false, error: 'Mật khẩu cần tối thiểu 4 ký tự.' };
  }

  const users = loadUsers();
  if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    return { ok: false, error: 'Tên tài khoản này đã tồn tại.' };
  }

  const newUser = {
    username,
    displayName,
    role: 'user',
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  saveUsers([...users, newUser]);

  const session = {
    username: newUser.username,
    displayName: newUser.displayName,
    role: newUser.role,
    loginAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }

  return { ok: true, user: session };
}

export function logoutUser() {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Tạo khóa lưu trữ riêng cho từng tài khoản.
 * Riêng tài khoản admin123 kế thừa trực tiếp baseKey để giữ nguyên 100% dữ liệu/lịch sử cũ.
 */
export function getUserStorageKey(baseKey, username) {
  if (!username || username === DEFAULT_ADMIN_USERNAME) {
    return baseKey;
  }
  return `${baseKey}__u_${username.toLowerCase()}`;
}
