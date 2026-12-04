/**
 * FloidHub — Main Application Controller
 * Mengatur navigasi 60FPS, feed, jelajah, chat, stalk user lain, notifikasi,
 * laporan ke email developer, & pengaturan profil (foto, bio, username, privat/publik).
 */

(function () {
  let activeTab = "home";
  let feedFilter = "all";
  let myProfileSubTab = "posts";
  let pendingPostImageBase64 = "";
  let pendingSettingsAvatarBase64 = null; // null = tidak diubah, "" = dihapus, "data:..." = baru
  let activeCommentPostId = null;
  let activeReportPostId = null;
  let activeChatPartnerUid = null;
  let activeStalkUid = null;

  /**
   * Kompresi gambar otomatis menggunakan offscreen canvas agar hemat storage & tetap 60FPS
   */
  function compressImageFile(file, maxDimension = 720, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDimension || h > maxDimension) {
            if (w > h) {
              h = Math.round((h * maxDimension) / w);
              w = maxDimension;
            } else {
              w = Math.round((w * maxDimension) / h);
              h = maxDimension;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function openModal(id) {
    document.getElementById(id)?.classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add("hidden");
  }

  function updateUnreadBadges() {
    const me = window.FloidStore.getCurrentUser();
    if (!me) return;

    const unreadNotifs = window.FloidStore.getNotifs().filter(
      (n) => n.toUid === me.uid && !n.read
    ).length;
    const badge = document.getElementById("notifBadge");
    if (unreadNotifs > 0) {
      badge.textContent = unreadNotifs > 99 ? "99+" : unreadNotifs;
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }

    const unreadChats = window.FloidStore.getChats().some(
      (m) => m.toUid === me.uid && !m.read
    );
    document.getElementById("chatUnreadDot")?.classList.toggle("hidden", !unreadChats);
  }

  function switchMainTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll(".nav-tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });

    document.getElementById("viewHome").classList.toggle("hidden", tabName !== "home");
    document.getElementById("viewExplore").classList.toggle("hidden", tabName !== "explore");
    document.getElementById("viewChat").classList.toggle("hidden", tabName !== "chat");
    document.getElementById("viewProfile").classList.toggle("hidden", tabName !== "profile");

    if (tabName === "home") renderFeed();
    if (tabName === "explore") renderExplore();
    if (tabName === "chat") renderChatThreads();
    if (tabName === "profile") renderMyProfile();
  }

  /* =========================================================
     1. RENDER BERANDA & INTERAKSI POSTINGAN
     ========================================================= */
  function renderFeed() {
    const me = window.FloidStore.getCurrentUser();
    if (!me) return;

    document.getElementById("quickComposeAvatar").innerHTML = window.FloidUI.renderAvatarInner(me);

    let posts = window.FloidStore.getPosts();
    if (feedFilter === "following") {
      const followingSet = new Set(me.following || []);
      posts = posts.filter((p) => followingSet.has(p.authorUid) || p.authorUid === me.uid);
    }

    const container = document.getElementById("feedContainer");
    if (posts.length === 0) {
      container.innerHTML = `
        <div class="empty-state-box">
          <h4>Belum ada postingan</h4>
          <p>${
            feedFilter === "following"
              ? "Ikuti pengguna lain di tab Jelajah untuk melihat postingan mereka di sini."
              : "Jadilah yang pertama membagikan momen di FloidHub!"
          }</p>
          <button type="button" class="btn-primary-gradient" onclick="document.getElementById('btnOpenComposer').click()">+ Buat Postingan Pertama</button>
        </div>
      `;
      return;
    }

    container.innerHTML = posts.map((p) => window.FloidUI.renderPostCard(p, me)).join("");
  }

  function toggleFollowUser(targetUid) {
    const me = window.FloidStore.getCurrentUser();
    if (!me || me.uid === targetUid) return;

    const users = window.FloidStore.getUsers();
    const myIdx = users.findIndex((u) => u.uid === me.uid);
    const targetIdx = users.findIndex((u) => u.uid === targetUid);
    if (myIdx === -1 || targetIdx === -1) return;

    const myFollowing = new Set(users[myIdx].following || []);
    const targetFollowers = new Set(users[targetIdx].followers || []);

    if (myFollowing.has(targetUid)) {
      myFollowing.delete(targetUid);
      targetFollowers.delete(me.uid);
      window.FloidStore.pushNotification({
        toUid: targetUid,
        fromUid: me.uid,
        type: "unfollow",
        text: "berhenti mengikuti Anda."
      });
      window.FloidUI.toast(`Berhenti mengikuti @${users[targetIdx].username}`);
    } else {
      myFollowing.add(targetUid);
      targetFollowers.add(me.uid);
      window.FloidStore.pushNotification({
        toUid: targetUid,
        fromUid: me.uid,
        type: "follow",
        text: "mulai mengikuti Anda."
      });
      window.FloidUI.toast(`Sekarang mengikuti @${users[targetIdx].username}`, "success");
    }

    users[myIdx].following = Array.from(myFollowing);
    users[targetIdx].followers = Array.from(targetFollowers);
    window.FloidStore.saveUsers(users);

    // Refresh tampilan yang sedang terbuka
    if (activeTab === "explore") renderExplore();
    if (activeTab === "profile") renderMyProfile();
    if (activeTab === "home") renderFeed();
    if (activeStalkUid === targetUid && !document.getElementById("stalkModal").classList.contains("hidden")) {
      openStalkProfile(targetUid);
    }
  }

  /* =========================================================
     2. JELAJAH & PENCARIAN AKUN (USERNAME / ID)
     ========================================================= */
  function renderExplore() {
    const me = window.FloidStore.getCurrentUser();
    if (!me) return;

    const query = document.getElementById("exploreSearchInput").value.trim().toLowerCase();
    const allUsers = window.FloidStore.getUsers().filter((u) => u.uid !== me.uid);

    const filtered = query
      ? allUsers.filter(
          (u) =>
            u.username.toLowerCase().includes(query.replace(/^@/, "")) ||
            u.name.toLowerCase().includes(query) ||
            u.accountId.toLowerCase().includes(query)
        )
      : allUsers;

    document.getElementById("exploreCountBadge").textContent = filtered.length;
    const listEl = document.getElementById("exploreResultsList");

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state-box">
          <h4>${query ? "Pengguna tidak ditemukan" : "Belum ada pengguna lain"}</h4>
          <p>${
            query
              ? "Coba cari dengan @username lain atau nomor ID akun (contoh: #1)."
              : "Saat pengguna baru mendaftar di FloidHub, profil mereka akan muncul di sini."
          }</p>
        </div>
      `;
      return;
    }

    const myFollowing = new Set(me.following || []);
    listEl.innerHTML = filtered
      .map((u) => {
        const isFollowing = myFollowing.has(u.uid);
        return `
          <div class="user-row-card">
            <div class="user-row-left" data-stalk-uid="${window.FloidUI.escapeHTML(u.uid)}">
              <div class="avatar-circle md">${window.FloidUI.renderAvatarInner(u)}</div>
              <div class="user-row-info">
                <div class="user-row-name">
                  <span>${window.FloidUI.escapeHTML(u.name)}</span>
                  ${window.FloidUI.renderDevBadge(u)}
                  <span class="id-chip">${window.FloidUI.escapeHTML(u.accountId)}</span>
                </div>
                <div class="user-row-sub">@${window.FloidUI.escapeHTML(u.username)} • ${u.isPrivate ? "Privat" : "Publik"}</div>
              </div>
            </div>
            <button type="button" class="btn-follow-sm ${isFollowing ? "following" : ""}" data-toggle-follow="${window.FloidUI.escapeHTML(u.uid)}">
              ${isFollowing ? "Mengikuti" : "Ikuti"}
            </button>
          </div>
        `;
      })
      .join("");
  }

  /* =========================================================
     3. STALK / CEK PROFIL PENGGUNA LAIN
     ========================================================= */
  function openStalkProfile(targetUid) {
    const me = window.FloidStore.getCurrentUser();
    if (!me) return;

    if (targetUid === me.uid) {
      closeModal("stalkModal");
      switchMainTab("profile");
      return;
    }

    const target = window.FloidStore.getUserById(targetUid);
    if (!target) return;

    activeStalkUid = targetUid;
    const container = document.getElementById("stalkProfileContent");
    const heroHtml = window.FloidUI.renderProfileHero(target, me, false);

    let postsSectionHtml = "";
    if (target.isPrivate) {
      postsSectionHtml = `
        <div class="private-lock-card">
          <div class="private-lock-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V7a4 4 0 018 0v4" stroke-linecap="round"/>
            </svg>
          </div>
          <h4>Akun Ini Privat</h4>
          <p class="muted-desc" style="margin-top:6px;">Pengguna ini mengatur profilnya menjadi privat. Postingan tidak ditampilkan secara publik.</p>
        </div>
      `;
    } else {
      const userPosts = window.FloidStore.getPosts().filter((p) => p.authorUid === target.uid);
      postsSectionHtml =
        userPosts.length === 0
          ? `<div class="empty-state-box"><h4>Belum ada postingan</h4><p>@${window.FloidUI.escapeHTML(target.username)} belum membuat postingan apa pun.</p></div>`
          : `<div class="feed-list">${userPosts.map((p) => window.FloidUI.renderPostCard(p, me)).join("")}</div>`;
    }

    container.innerHTML = `
      <div class="profile-hero-card">${heroHtml}</div>
      <div class="section-label-row"><span>Postingan @${window.FloidUI.escapeHTML(target.username)}</span></div>
      ${postsSectionHtml}
    `;

    openModal("stalkModal");
  }

  /* =========================================================
     4. DIRECT MESSAGE (CHAT)
     ========================================================= */
  function renderChatThreads() {
    const me = window.FloidStore.getCurrentUser();
    if (!me) return;

    document.getElementById("chatListPane").classList.remove("hidden");
    document.getElementById("chatRoomPane").classList.add("hidden");
    activeChatPartnerUid = null;

    const chats = window.FloidStore.getChats();
    const partnerMap = new Map();

    chats.forEach((m) => {
      if (m.fromUid === me.uid || m.toUid === me.uid) {
        const partnerUid = m.fromUid === me.uid ? m.toUid : m.fromUid;
        partnerMap.set(partnerUid, m);
      }
    });

    const listEl = document.getElementById("chatThreadList");
    if (partnerMap.size === 0) {
      listEl.innerHTML = `
        <div class="empty-state-box">
          <h4>Belum ada percakapan</h4>
          <p>Buka profil pengguna lain di Jelajah lalu tekan <strong>Kirim Pesan</strong> untuk mulai mengobrol.</p>
        </div>
      `;
      return;
    }

    const threads = Array.from(partnerMap.entries()).reverse();
    listEl.innerHTML = threads
      .map(([partnerUid, lastMsg]) => {
        const partner = window.FloidStore.getUserById(partnerUid);
        if (!partner) return "";
        return `
          <div class="user-row-card" style="cursor:pointer;" data-open-chat-room="${window.FloidUI.escapeHTML(partner.uid)}">
            <div class="user-row-left">
              <div class="avatar-circle md">${window.FloidUI.renderAvatarInner(partner)}</div>
              <div class="user-row-info">
                <div class="user-row-name">
                  <span>${window.FloidUI.escapeHTML(partner.name)}</span>
                  ${window.FloidUI.renderDevBadge(partner)}
                </div>
                <div class="user-row-sub">${window.FloidUI.escapeHTML(lastMsg.text)}</div>
              </div>
            </div>
            <span class="id-chip">${window.FloidUI.timeAgo(lastMsg.createdAt)}</span>
          </div>
        `;
      })
      .join("");
  }

  function openChatRoom(partnerUid) {
    const me = window.FloidStore.getCurrentUser();
    const partner = window.FloidStore.getUserById(partnerUid);
    if (!me || !partner) return;

    closeModal("stalkModal");
    if (activeTab !== "chat") switchMainTab("chat");

    activeChatPartnerUid = partnerUid;
    document.getElementById("chatListPane").classList.add("hidden");
    document.getElementById("chatRoomPane").classList.remove("hidden");

    document.getElementById("chatPartnerHeader").innerHTML = `
      <div class="avatar-circle sm">${window.FloidUI.renderAvatarInner(partner)}</div>
      <div>
        <div class="user-row-name">
          <span>${window.FloidUI.escapeHTML(partner.name)}</span>
          ${window.FloidUI.renderDevBadge(partner)}
        </div>
        <div class="user-row-sub">@${window.FloidUI.escapeHTML(partner.username)} • ${window.FloidUI.escapeHTML(partner.accountId)}</div>
      </div>
    `;
    document.getElementById("chatPartnerHeader").onclick = () => openStalkProfile(partner.uid);

    // Tandai pesan terbaca
    const chats = window.FloidStore.getChats();
    let changed = false;
    chats.forEach((m) => {
      if (m.fromUid === partnerUid && m.toUid === me.uid && !m.read) {
        m.read = true;
        changed = true;
      }
    });
    if (changed) {
      window.FloidStore.saveChats(chats);
      updateUnreadBadges();
    }

    const roomMsgs = chats.filter(
      (m) =>
        (m.fromUid === me.uid && m.toUid === partnerUid) ||
        (m.fromUid === partnerUid && m.toUid === me.uid)
    );

    const box = document.getElementById("chatMessagesContainer");
    if (roomMsgs.length === 0) {
      box.innerHTML = `<p class="muted-desc" style="text-align:center;margin:auto;">Mulai percakapan dengan @${window.FloidUI.escapeHTML(partner.username)}</p>`;
    } else {
      box.innerHTML = roomMsgs
        .map(
          (m) => `
          <div class="chat-bubble ${m.fromUid === me.uid ? "me" : "them"}">
            <div>${window.FloidUI.escapeHTML(m.text)}</div>
            <span class="chat-time">${window.FloidUI.timeAgo(m.createdAt)}</span>
          </div>
        `
        )
        .join("");
      box.scrollTop = box.scrollHeight;
    }
  }

  /* =========================================================
     5. PROFIL SAYA & PENGATURAN AKUN
     ========================================================= */
  function renderMyProfile() {
    const me = window.FloidStore.getCurrentUser();
    if (!me) return;

    const heroCard = document.getElementById("myProfileHeaderCard");
    heroCard.innerHTML = window.FloidUI.renderProfileHero(me, me, true);

    document.getElementById("btnTriggerSettings")?.addEventListener("click", openProfileSettings);

    const allPosts = window.FloidStore.getPosts();
    const list =
      myProfileSubTab === "posts"
        ? allPosts.filter((p) => p.authorUid === me.uid)
        : allPosts.filter((p) => Array.isArray(p.likes) && p.likes.includes(me.uid));

    const container = document.getElementById("myProfilePostsList");
    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state-box">
          <h4>${myProfileSubTab === "posts" ? "Belum ada postingan" : "Belum ada postingan disukai"}</h4>
          <p>${
            myProfileSubTab === "posts"
              ? "Postingan yang Anda bagikan akan tampil rapi di sini."
              : "Tekan ikon hati pada postingan untuk menyimpannya di sini."
          }</p>
        </div>
      `;
    } else {
      container.innerHTML = list.map((p) => window.FloidUI.renderPostCard(p, me)).join("");
    }
  }

  function openProfileSettings() {
    const me = window.FloidStore.getCurrentUser();
    if (!me) return;

    pendingSettingsAvatarBase64 = null;
    document.getElementById("settingsAvatarPreview").innerHTML = window.FloidUI.renderAvatarInner(me);
    document.getElementById("settingsAccountIdDisplay").textContent = me.accountId;
    document.getElementById("settingsNameInput").value = me.name;
    document.getElementById("settingsUsernameInput").value = me.username;
    document.getElementById("settingsBioInput").value = me.bio || "";

    const toggle = document.getElementById("settingsPrivateToggle");
    toggle.checked = Boolean(me.isPrivate);
    updatePrivacyLabel(toggle.checked);

    openModal("settingsModal");
  }

  function updatePrivacyLabel(isPrivate) {
    document.getElementById("privacyStatusTitle").textContent = isPrivate ? "Akun Privat" : "Akun Publik";
    document.getElementById("privacyStatusDesc").textContent = isPrivate
      ? "Hanya Anda yang dapat melihat daftar postingan Anda saat pengguna lain membuka profil."
      : "Semua pengguna dapat melihat postingan dan aktivitas profil Anda.";
  }

  /* =========================================================
     6. NOTIFIKASI & KOMENTAR
     ========================================================= */
  function renderNotificationsModal() {
    const me = window.FloidStore.getCurrentUser();
    if (!me) return;

    const myNotifs = window.FloidStore.getNotifs().filter((n) => n.toUid === me.uid);
    const container = document.getElementById("notificationsListContainer");

    if (myNotifs.length === 0) {
      container.innerHTML = `<div class="empty-state-box"><h4>Belum ada notifikasi</h4><p>Interaksi seperti like, komentar, share, dan pengikut baru akan muncul di sini.</p></div>`;
    } else {
      container.innerHTML = myNotifs
        .map((n) => {
          const actor = window.FloidStore.getUserById(n.fromUid);
          const actorName = actor ? actor.name : "Sistem FloidHub";
          return `
            <div class="notif-card ${n.read ? "" : "unread"}">
              <div class="user-row-left" ${actor ? `data-stalk-uid="${window.FloidUI.escapeHTML(actor.uid)}"` : ""}>
                <div class="avatar-circle sm">${actor ? window.FloidUI.renderAvatarInner(actor) : "!"}</div>
                <div class="user-row-info">
                  <div style="font-size:13px;"><strong>${window.FloidUI.escapeHTML(actorName)}</strong> ${window.FloidUI.escapeHTML(n.text)}</div>
                  <div class="user-row-sub">${window.FloidUI.timeAgo(n.createdAt)}</div>
                </div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    openModal("notifModal");
  }

  function openCommentsModal(postId) {
    activeCommentPostId = postId;
    const post = window.FloidStore.getPosts().find((p) => p.id === postId);
    if (!post) return;

    const container = document.getElementById("commentsListContainer");
    const comments = post.comments || [];

    if (comments.length === 0) {
      container.innerHTML = `<p class="muted-desc" style="text-align:center;margin:auto;">Belum ada komentar. Jadilah yang pertama berkomentar!</p>`;
    } else {
      container.innerHTML = comments
        .map((c) => {
          const author = window.FloidStore.getUserById(c.authorUid);
          return `
            <div class="comment-item">
              <div class="post-name-row" style="margin-bottom:4px;cursor:pointer;" ${author ? `data-stalk-uid="${window.FloidUI.escapeHTML(author.uid)}"` : ""}>
                <strong>${window.FloidUI.escapeHTML(author ? author.name : "Pengguna")}</strong>
                ${author ? window.FloidUI.renderDevBadge(author) : ""}
                <span class="user-row-sub">• ${window.FloidUI.timeAgo(c.createdAt)}</span>
              </div>
              <div style="font-size:13.5px;color:#e2e8f0;">${window.FloidUI.escapeHTML(c.text)}</div>
            </div>
          `;
        })
        .join("");
    }

    openModal("commentModal");
  }

  function openFollowListModal(targetUid, mode) {
    const target = window.FloidStore.getUserById(targetUid);
    if (!target) return;

    const uids = mode === "followers" ? target.followers || [] : target.following || [];
    document.getElementById("followListModalTitle").textContent =
      mode === "followers" ? `Pengikut (${uids.length})` : `Mengikuti (${uids.length})`;

    const container = document.getElementById("followListContainer");
    if (uids.length === 0) {
      container.innerHTML = `<p class="muted-desc" style="text-align:center;padding:24px 0;">Belum ada daftar ${mode === "followers" ? "pengikut" : "mengikuti"}.</p>`;
    } else {
      container.innerHTML = uids
        .map((uid) => {
          const u = window.FloidStore.getUserById(uid);
          if (!u) return "";
          return `
            <div class="user-row-card">
              <div class="user-row-left" data-stalk-uid="${window.FloidUI.escapeHTML(u.uid)}">
                <div class="avatar-circle sm">${window.FloidUI.renderAvatarInner(u)}</div>
                <div class="user-row-info">
                  <div class="user-row-name">
                    <span>${window.FloidUI.escapeHTML(u.name)}</span>
                    ${window.FloidUI.renderDevBadge(u)}
                    <span class="id-chip">${window.FloidUI.escapeHTML(u.accountId)}</span>
                  </div>
                  <div class="user-row-sub">@${window.FloidUI.escapeHTML(u.username)}</div>
                </div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    openModal("followListModal");
  }

  /* =========================================================
     7. BOOTSTRAP & EVENT DELEGATION
     ========================================================= */
  function enterAuthenticatedApp() {
    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("appShell").classList.remove("hidden");
    updateUnreadBadges();
    switchMainTab("home");
  }

  function logoutToAuthScreen() {
    window.FloidStore.setCurrentSessionUid(null);
    closeModal("settingsModal");
    document.getElementById("appShell").classList.add("hidden");
    document.getElementById("authScreen").classList.remove("hidden");
    window.FloidUI.toast("Anda telah keluar dari akun.");
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.FloidParticles.start();

    window.FloidAuth.initAuthEvents(() => {
      enterAuthenticatedApp();
    });

    // Cek sesi aktif saat halaman dibuka
    const existingUser = window.FloidStore.getCurrentUser();
    if (existingUser) {
      enterAuthenticatedApp();
    }

    // Navigasi Bar Bawah
    document.querySelectorAll(".nav-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchMainTab(btn.dataset.tab));
    });

    // Filter Beranda
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        feedFilter = pill.dataset.feedFilter;
        renderFeed();
      });
    });

    // Sub-tab Profil Saya
    document.querySelectorAll(".profile-subtab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".profile-subtab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        myProfileSubTab = tab.dataset.profileTab;
        renderMyProfile();
      });
    });

    // Pencarian Jelajah
    document.getElementById("exploreSearchInput").addEventListener("input", renderExplore);

    // Buka Modal Buat Postingan
    const openComposerHandler = () => {
      document.getElementById("postContentInput").value = "";
      document.getElementById("postCharCounter").textContent = "0/500";
      pendingPostImageBase64 = "";
      document.getElementById("postImagePreviewWrap").classList.add("hidden");
      openModal("composerModal");
    };
    document.getElementById("btnOpenComposer").addEventListener("click", openComposerHandler);
    document.getElementById("quickComposeTrigger").addEventListener("click", openComposerHandler);

    document.getElementById("postContentInput").addEventListener("input", (e) => {
      document.getElementById("postCharCounter").textContent = `${e.target.value.length}/500`;
    });

    document.getElementById("postImageInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingPostImageBase64 = await compressImageFile(file, 720, 0.8);
        document.getElementById("postImagePreview").src = pendingPostImageBase64;
        document.getElementById("postImagePreviewWrap").classList.remove("hidden");
      } catch {
        window.FloidUI.toast("Gagal memproses gambar.", "error");
      }
    });

    document.getElementById("btnRemovePostImage").addEventListener("click", () => {
      pendingPostImageBase64 = "";
      document.getElementById("postImageInput").value = "";
      document.getElementById("postImagePreviewWrap").classList.add("hidden");
    });

    // Publikasikan Postingan
    document.getElementById("btnPublishPost").addEventListener("click", () => {
      const me = window.FloidStore.getCurrentUser();
      if (!me) return;

      const content = document.getElementById("postContentInput").value.trim();
      const tag = document.getElementById("postTagSelect").value;

      if (!content && !pendingPostImageBase64) {
        window.FloidUI.toast("Tulis sesuatu atau pilih foto terlebih dahulu.", "warning");
        return;
      }

      const posts = window.FloidStore.getPosts();
      posts.unshift({
        id: "pst_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        authorUid: me.uid,
        content,
        tag,
        imageUrl: pendingPostImageBase64,
        likes: [],
        comments: [],
        createdAt: new Date().toISOString()
      });

      window.FloidStore.savePosts(posts);
      closeModal("composerModal");
      window.FloidUI.toast("Postingan berhasil dipublikasikan!", "success");
      if (activeTab === "profile") renderMyProfile();
      else switchMainTab("home");
    });

    // Kirim Komentar
    document.getElementById("commentSubmitForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const me = window.FloidStore.getCurrentUser();
      if (!me || !activeCommentPostId) return;

      const input = document.getElementById("commentInputField");
      const text = input.value.trim();
      if (!text) return;

      const posts = window.FloidStore.getPosts();
      const post = posts.find((p) => p.id === activeCommentPostId);
      if (!post) return;

      post.comments = post.comments || [];
      post.comments.push({
        id: "cmt_" + Date.now(),
        authorUid: me.uid,
        text,
        createdAt: new Date().toISOString()
      });

      window.FloidStore.savePosts(posts);
      window.FloidStore.pushNotification({
        toUid: post.authorUid,
        fromUid: me.uid,
        type: "comment",
        text: `mengomentari postingan Anda: "${text.slice(0, 36)}"`,
        postId: post.id
      });

      input.value = "";
      openCommentsModal(post.id);
      if (activeTab === "home") renderFeed();
      if (activeTab === "profile") renderMyProfile();
    });

    // Notifikasi Modal
    document.getElementById("btnOpenNotifications").addEventListener("click", renderNotificationsModal);
    document.getElementById("btnMarkAllNotifRead").addEventListener("click", () => {
      const me = window.FloidStore.getCurrentUser();
      if (!me) return;
      const notifs = window.FloidStore.getNotifs();
      notifs.forEach((n) => {
        if (n.toUid === me.uid) n.read = true;
      });
      window.FloidStore.saveNotifs(notifs);
      updateUnreadBadges();
      renderNotificationsModal();
    });

    // Kirim Laporan Postingan ke Email Developer
    document.getElementById("btnSubmitReport").addEventListener("click", async () => {
      const me = window.FloidStore.getCurrentUser();
      const post = window.FloidStore.getPosts().find((p) => p.id === activeReportPostId);
      if (!me || !post) return;

      const reason =
        document.querySelector('input[name="reportReason"]:checked')?.value || "Pelanggaran Konten";
      const note = document.getElementById("reportExtraNote").value.trim();
      const author = window.FloidStore.getUserById(post.authorUid);

      await window.FloidEmail.sendDeveloperReport({
        postId: post.id,
        reporter: `${me.name} (@${me.username} / ${me.accountId})`,
        author: author ? `${author.name} (@${author.username} / ${author.accountId})` : post.authorUid,
        reason,
        note,
        excerpt: post.content.slice(0, 140)
      });

      document.getElementById("reportExtraNote").value = "";
      closeModal("reportModal");
      window.FloidUI.toast("Laporan terkirim ke tim Developer.", "success");
    });

    // Chat Room Events
    document.getElementById("btnBackChatList").addEventListener("click", renderChatThreads);
    document.getElementById("chatSendForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const me = window.FloidStore.getCurrentUser();
      if (!me || !activeChatPartnerUid) return;

      const input = document.getElementById("chatMessageInput");
      const text = input.value.trim();
      if (!text) return;

      const chats = window.FloidStore.getChats();
      chats.push({
        id: "msg_" + Date.now(),
        fromUid: me.uid,
        toUid: activeChatPartnerUid,
        text,
        read: false,
        createdAt: new Date().toISOString()
      });
      window.FloidStore.saveChats(chats);

      input.value = "";
      openChatRoom(activeChatPartnerUid);
    });

    // Pengaturan Profil: Foto, Username, Bio, Privat/Publik, & Logout
    document.getElementById("settingsAvatarInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingSettingsAvatarBase64 = await compressImageFile(file, 256, 0.85);
        document.getElementById("settingsAvatarPreview").innerHTML = `<img src="${pendingSettingsAvatarBase64}" alt="Avatar baru" />`;
      } catch {
        window.FloidUI.toast("Gagal memuat foto profil.", "error");
      }
    });

    document.getElementById("btnResetAvatar").addEventListener("click", () => {
      const me = window.FloidStore.getCurrentUser();
      if (!me) return;
      pendingSettingsAvatarBase64 = "";
      const tempUser = Object.assign({}, me, { avatarUrl: "" });
      document.getElementById("settingsAvatarPreview").innerHTML = window.FloidUI.renderAvatarInner(tempUser);
    });

    document.getElementById("settingsUsernameInput").addEventListener("input", (e) => {
      e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, "");
    });

    document.getElementById("settingsPrivateToggle").addEventListener("change", (e) => {
      updatePrivacyLabel(e.target.checked);
    });

    document.getElementById("btnSaveSettings").addEventListener("click", () => {
      const me = window.FloidStore.getCurrentUser();
      if (!me) return;

      const newName = document.getElementById("settingsNameInput").value.trim();
      const newUsername = document.getElementById("settingsUsernameInput").value.trim().toLowerCase();
      const newBio = document.getElementById("settingsBioInput").value.trim();
      const isPrivate = document.getElementById("settingsPrivateToggle").checked;

      if (newName.length < 2) {
        window.FloidUI.toast("Nama tampilan minimal 2 karakter.", "error");
        return;
      }
      if (newUsername.length < 3) {
        window.FloidUI.toast("Username minimal 3 karakter.", "error");
        return;
      }

      const duplicateUser = window.FloidStore.getUserByUsername(newUsername);
      if (duplicateUser && duplicateUser.uid !== me.uid) {
        window.FloidUI.toast(`Username @${newUsername} sudah dipakai pengguna lain.`, "error");
        return;
      }

      const users = window.FloidStore.getUsers();
      const idx = users.findIndex((u) => u.uid === me.uid);
      if (idx !== -1) {
        users[idx].name = newName;
        users[idx].username = newUsername;
        users[idx].bio = newBio;
        users[idx].isPrivate = isPrivate;
        if (pendingSettingsAvatarBase64 !== null) {
          users[idx].avatarUrl = pendingSettingsAvatarBase64;
        }
        window.FloidStore.saveUsers(users);
      }

      closeModal("settingsModal");
      window.FloidUI.toast("Pengaturan profil berhasil disimpan!", "success");
      renderMyProfile();
    });

    document.getElementById("btnLogout").addEventListener("click", logoutToAuthScreen);

    // Tutup Modal via Tombol Close atau Backdrop
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });

    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.add("hidden");
      });
    });

    // Global Event Delegation untuk Card Actions, Stalking, Like, Share, Report, Follow
    document.body.addEventListener("click", (e) => {
      const me = window.FloidStore.getCurrentUser();
      if (!me) return;

      // Tutup dropdown postingan jika klik di luar
      if (!e.target.closest(".post-menu-wrap")) {
        document.querySelectorAll(".post-dropdown").forEach((d) => d.classList.add("hidden"));
      }

      // Toggle menu titik tiga postingan
      const toggleMenuBtn = e.target.closest("[data-toggle-menu]");
      if (toggleMenuBtn) {
        const menuId = "menu_" + toggleMenuBtn.dataset.toggleMenu;
        document.querySelectorAll(".post-dropdown").forEach((d) => {
          if (d.id !== menuId) d.classList.add("hidden");
        });
        document.getElementById(menuId)?.classList.toggle("hidden");
        return;
      }

      // Hapus postingan milik sendiri
      const deletePostBtn = e.target.closest("[data-delete-post]");
      if (deletePostBtn) {
        const postId = deletePostBtn.dataset.deletePost;
        const remaining = window.FloidStore.getPosts().filter((p) => p.id !== postId);
        window.FloidStore.savePosts(remaining);
        window.FloidUI.toast("Postingan dihapus.");
        if (activeTab === "home") renderFeed();
        if (activeTab === "profile") renderMyProfile();
        return;
      }

      // Laporkan postingan
      const reportPostBtn = e.target.closest("[data-report-post]");
      if (reportPostBtn) {
        activeReportPostId = reportPostBtn.dataset.reportPost;
        openModal("reportModal");
        return;
      }

      // Like postingan
      const likeBtn = e.target.closest("[data-like-post]");
      if (likeBtn) {
        const postId = likeBtn.dataset.likePost;
        const posts = window.FloidStore.getPosts();
        const post = posts.find((p) => p.id === postId);
        if (!post) return;

        post.likes = post.likes || [];
        const idx = post.likes.indexOf(me.uid);
        if (idx === -1) {
          post.likes.push(me.uid);
          window.FloidStore.pushNotification({
            toUid: post.authorUid,
            fromUid: me.uid,
            type: "like",
            text: "menyukai postingan Anda.",
            postId: post.id
          });
        } else {
          post.likes.splice(idx, 1);
        }
        window.FloidStore.savePosts(posts);

        if (activeTab === "home") renderFeed();
        if (activeTab === "profile") renderMyProfile();
        if (activeStalkUid && !document.getElementById("stalkModal").classList.contains("hidden")) {
          openStalkProfile(activeStalkUid);
        }
        return;
      }

      // Buka komentar
      const commentBtn = e.target.closest("[data-comment-post]");
      if (commentBtn) {
        openCommentsModal(commentBtn.dataset.commentPost);
        return;
      }

      // Bagikan postingan
      const shareBtn = e.target.closest("[data-share-post]");
      if (shareBtn) {
        const post = window.FloidStore.getPosts().find((p) => p.id === shareBtn.dataset.sharePost);
        if (post) {
          window.FloidStore.pushNotification({
            toUid: post.authorUid,
            fromUid: me.uid,
            type: "share",
            text: "membagikan postingan Anda.",
            postId: post.id
          });
          window.FloidUI.toast("Tautan postingan disalin ke papan klip!", "success");
        }
        return;
      }

      // Follow / Unfollow
      const followBtn = e.target.closest("[data-toggle-follow]");
      if (followBtn) {
        toggleFollowUser(followBtn.dataset.toggleFollow);
        return;
      }

      // Mulai Chat dari Profil / Stalk
      const startChatBtn = e.target.closest("[data-start-chat]");
      if (startChatBtn) {
        openChatRoom(startChatBtn.dataset.startChat);
        return;
      }

      // Buka Chat Room dari daftar thread
      const openThreadBtn = e.target.closest("[data-open-chat-room]");
      if (openThreadBtn) {
        openChatRoom(openThreadBtn.dataset.openChatRoom);
        return;
      }

      // Buka Daftar Pengikut / Mengikuti
      const followListTrigger = e.target.closest("[data-open-follow-list]");
      if (followListTrigger) {
        openFollowListModal(
          followListTrigger.dataset.targetUid,
          followListTrigger.dataset.openFollowList
        );
        return;
      }

      // Stalk / Cek Profil Pengguna Lain
      const stalkTrigger = e.target.closest("[data-stalk-uid]");
      if (stalkTrigger) {
        closeModal("notifModal");
        closeModal("commentModal");
        closeModal("followListModal");
        openStalkProfile(stalkTrigger.dataset.stalkUid);
      }
    });
  });
})();
