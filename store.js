/**
 * FloidHub — Data Store & State Management (Clean Final Version)
 * Tanpa user dummy/demo. Hanya memuat akun khusus Developer (#1).
 */

window.FloidStore = (function () {
  const KEYS = window.FLOID_CONFIG.STORAGE_KEYS;

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.error("Gagal membaca storage:", key, err);
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error("Gagal menyimpan ke storage:", key, err);
    }
  }

  function initDatabase() {
    let users = readJSON(KEYS.USERS, null);
    const devSeed = Object.assign({}, window.FLOID_CONFIG.DEVELOPER_ACCOUNT);

    if (!Array.isArray(users) || users.length === 0) {
      users = [devSeed];
      writeJSON(KEYS.USERS, users);
    } else {
      // Pastikan akun developer #1 selalu ada dan menjaga atribut dasarnya
      const devIdx = users.findIndex(
        (u) => u.email.toLowerCase() === devSeed.email.toLowerCase() || u.accountId === "#1"
      );
      if (devIdx === -1) {
        users.unshift(devSeed);
        writeJSON(KEYS.USERS, users);
      } else {
        users[devIdx].accountId = "#1";
        users[devIdx].isDeveloper = true;
        writeJSON(KEYS.USERS, users);
      }
    }

    if (!Array.isArray(readJSON(KEYS.POSTS, null))) {
      writeJSON(KEYS.POSTS, []);
    }
    if (!Array.isArray(readJSON(KEYS.CHATS, null))) {
      writeJSON(KEYS.CHATS, []);
    }
    if (!Array.isArray(readJSON(KEYS.NOTIFS, null))) {
      writeJSON(KEYS.NOTIFS, []);
    }
  }

  function getUsers() {
    return readJSON(KEYS.USERS, []);
  }

  function saveUsers(users) {
    writeJSON(KEYS.USERS, users);
  }

  function getUserById(uid) {
    return getUsers().find((u) => u.uid === uid) || null;
  }

  function getUserByEmail(email) {
    const clean = String(email || "").trim().toLowerCase();
    return getUsers().find((u) => u.email.toLowerCase() === clean) || null;
  }

  function getUserByUsername(username) {
    const clean = String(username || "").replace(/^@/, "").trim().toLowerCase();
    return getUsers().find((u) => u.username.toLowerCase() === clean) || null;
  }

  function generateUnique4DigitId() {
    const existingIds = new Set(getUsers().map((u) => u.accountId));
    let candidate = "";
    let attempts = 0;
    do {
      const num = Math.floor(1000 + Math.random() * 9000); // 1000 - 9999
      candidate = "#" + num;
      attempts++;
    } while (existingIds.has(candidate) && attempts < 2000);
    return candidate;
  }

  function getCurrentSessionUid() {
    return localStorage.getItem(KEYS.SESSION) || null;
  }

  function setCurrentSessionUid(uid) {
    if (uid) {
      localStorage.setItem(KEYS.SESSION, uid);
    } else {
      localStorage.removeItem(KEYS.SESSION);
    }
  }

  function getCurrentUser() {
    const uid = getCurrentSessionUid();
    return uid ? getUserById(uid) : null;
  }

  function getPosts() {
    return readJSON(KEYS.POSTS, []);
  }

  function savePosts(posts) {
    writeJSON(KEYS.POSTS, posts);
  }

  function getNotifs() {
    return readJSON(KEYS.NOTIFS, []);
  }

  function saveNotifs(notifs) {
    writeJSON(KEYS.NOTIFS, notifs);
  }

  function pushNotification({ toUid, fromUid, type, text, postId = null }) {
    if (!toUid || toUid === fromUid) return;
    const notifs = getNotifs();
    notifs.unshift({
      id: "ntf_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      toUid,
      fromUid,
      type,
      text,
      postId,
      read: false,
      createdAt: new Date().toISOString()
    });
    saveNotifs(notifs.slice(0, 100));
  }

  function getChats() {
    return readJSON(KEYS.CHATS, []);
  }

  function saveChats(chats) {
    writeJSON(KEYS.CHATS, chats);
  }

  initDatabase();

  return {
    initDatabase,
    getUsers,
    saveUsers,
    getUserById,
    getUserByEmail,
    getUserByUsername,
    generateUnique4DigitId,
    getCurrentSessionUid,
    setCurrentSessionUid,
    getCurrentUser,
    getPosts,
    savePosts,
    getNotifs,
    saveNotifs,
    pushNotification,
    getChats,
    saveChats
  };
})();
