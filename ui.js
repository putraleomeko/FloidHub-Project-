/**
 * FloidHub — Komponen UI Modular, Ikon & Renderer Tampilan
 */

window.FloidUI = (function () {
  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function timeAgo(isoDate) {
    const diff = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
    if (diff < 60) return "Baru saja";
    if (diff < 3600) return Math.floor(diff / 60) + "m lalu";
    if (diff < 86400) return Math.floor(diff / 3600) + "j lalu";
    return Math.floor(diff / 86400) + "h lalu";
  }

  function toast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const item = document.createElement("div");
    item.className = `toast-item ${type}`;
    item.textContent = message;
    container.appendChild(item);

    setTimeout(() => {
      item.style.opacity = "0";
      item.style.transform = "translate3d(0, -10px, 0)";
      item.style.transition = "opacity 0.2s ease, transform 0.2s ease";
      setTimeout(() => item.remove(), 220);
    }, 3200);
  }

  function renderAvatarInner(user) {
    if (!user) return "?";
    if (user.avatarUrl) {
      return `<img src="${escapeHTML(user.avatarUrl)}" alt="${escapeHTML(user.name)}" loading="lazy" />`;
    }
    const initials = user.name
      .split(" ")
      .slice(0, 2)
      .map((w) => w[0] || "")
      .join("")
      .toUpperCase();
    return escapeHTML(initials || "U");
  }

  function renderDevBadge(user) {
    if (!user || !user.isDeveloper) return "";
    return `
      <span class="dev-badge" title="Akun Pengembang Resmi FloidHub">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
          <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        Developer
      </span>
    `;
  }

  function renderPostCard(post, currentUser) {
    const author = window.FloidStore.getUserById(post.authorUid);
    if (!author) return "";

    const isLiked = Array.isArray(post.likes) && post.likes.includes(currentUser.uid);
    const isOwnPost = author.uid === currentUser.uid;
    const likeCount = post.likes ? post.likes.length : 0;
    const commentCount = post.comments ? post.comments.length : 0;

    return `
      <article class="post-card" data-post-id="${escapeHTML(post.id)}">
        <div class="post-header">
          <div class="post-author-trigger" data-stalk-uid="${escapeHTML(author.uid)}">
            <div class="avatar-circle md">${renderAvatarInner(author)}</div>
            <div class="post-author-meta">
              <div class="post-name-row">
                <span class="post-author-name">${escapeHTML(author.name)}</span>
                ${renderDevBadge(author)}
                <span class="id-chip">${escapeHTML(author.accountId)}</span>
              </div>
              <div class="post-sub-row">
                <span>@${escapeHTML(author.username)}</span>
                <span>•</span>
                <span>${timeAgo(post.createdAt)}</span>
              </div>
            </div>
          </div>

          <div class="post-menu-wrap">
            <button type="button" class="post-more-btn" data-toggle-menu="${escapeHTML(post.id)}" aria-label="Opsi postingan">
              <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
                <circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>
              </svg>
            </button>
            <div id="menu_${escapeHTML(post.id)}" class="post-dropdown hidden">
              ${
                isOwnPost
                  ? `<button type="button" class="danger" data-delete-post="${escapeHTML(post.id)}">🗑️ Hapus Postingan</button>`
                  : `<button type="button" class="danger" data-report-post="${escapeHTML(post.id)}">🚩 Laporkan Postingan</button>`
              }
            </div>
          </div>
        </div>

        <div class="post-body-text">${escapeHTML(post.content)}</div>
        ${post.tag ? `<span class="post-tag-pill">${escapeHTML(post.tag)}</span>` : ""}
        ${post.imageUrl ? `<img class="post-media-img" src="${escapeHTML(post.imageUrl)}" alt="Lampiran postingan" loading="lazy" />` : ""}

        <div class="post-actions-bar">
          <button type="button" class="post-action-btn ${isLiked ? "liked" : ""}" data-like-post="${escapeHTML(post.id)}">
            <svg viewBox="0 0 24 24" fill="${isLiked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2">
              <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span>${likeCount}</span>
          </button>

          <button type="button" class="post-action-btn" data-comment-post="${escapeHTML(post.id)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span>${commentCount}</span>
          </button>

          <button type="button" class="post-action-btn" data-share-post="${escapeHTML(post.id)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
              <path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"/>
            </svg>
            <span>Bagikan</span>
          </button>
        </div>
      </article>
    `;
  }

  function renderProfileHero(targetUser, currentUser, isOwnProfile) {
    const allPosts = window.FloidStore.getPosts();
    const postCount = allPosts.filter((p) => p.authorUid === targetUser.uid).length;
    const followerCount = Array.isArray(targetUser.followers) ? targetUser.followers.length : 0;
    const followingCount = Array.isArray(targetUser.following) ? targetUser.following.length : 0;
    const isFollowing = Array.isArray(currentUser.following) && currentUser.following.includes(targetUser.uid);

    return `
      <div class="profile-cover"></div>
      <div class="profile-hero-body">
        <div class="profile-top-row">
          <div class="avatar-circle lg">${renderAvatarInner(targetUser)}</div>
          <span class="privacy-chip">
            ${targetUser.isPrivate ? "🔒 Akun Privat" : "🌐 Akun Publik"}
          </span>
        </div>

        <div class="profile-name-block">
          <h2>
            <span>${escapeHTML(targetUser.name)}</span>
            ${renderDevBadge(targetUser)}
          </h2>
          <div class="profile-handle-row">
            <span class="profile-username">@${escapeHTML(targetUser.username)}</span>
            <span class="id-chip">ID ${escapeHTML(targetUser.accountId)}</span>
          </div>
        </div>

        ${targetUser.bio ? `<p class="profile-bio-text">${escapeHTML(targetUser.bio)}</p>` : ""}

        <div class="profile-stats-row">
          <div class="stat-box">
            <span class="stat-value">${postCount}</span>
            <span class="stat-label">Postingan</span>
          </div>
          <div class="stat-box" data-open-follow-list="followers" data-target-uid="${escapeHTML(targetUser.uid)}">
            <span class="stat-value">${followerCount}</span>
            <span class="stat-label">Pengikut</span>
          </div>
          <div class="stat-box" data-open-follow-list="following" data-target-uid="${escapeHTML(targetUser.uid)}">
            <span class="stat-value">${followingCount}</span>
            <span class="stat-label">Mengikuti</span>
          </div>
        </div>

        <div class="profile-action-buttons">
          ${
            isOwnProfile
              ? `<button type="button" id="btnTriggerSettings" class="btn-secondary-full">⚙️ Edit & Pengaturan Profil</button>`
              : `
                <button type="button" class="btn-primary-gradient" style="flex:1;padding:10px;" data-toggle-follow="${escapeHTML(targetUser.uid)}">
                  ${isFollowing ? "Mengikuti" : "Ikuti"}
                </button>
                <button type="button" class="btn-secondary-full" data-start-chat="${escapeHTML(targetUser.uid)}">
                  💬 Kirim Pesan
                </button>
              `
          }
        </div>
      </div>
    `;
  }

  return {
    escapeHTML,
    timeAgo,
    toast,
    renderAvatarInner,
    renderDevBadge,
    renderPostCard,
    renderProfileHero
  };
})();
