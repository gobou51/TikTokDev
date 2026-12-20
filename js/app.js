const API_URL = "https://script.google.com/macros/s/AKfycbw5YDWhpOCvtgwlRo-Ki1Xv6yrs4q1QkNSlDkVl1c5EQsFC5LRJ7zy3tcpGoN8L18ywwA/exec";

const VALUE_FLAG = {
    CONTACT: "2",
    CHANGE_PASS: "3",
    USE_POINT: "5",
    USED_POINT_LIST: "6",
    DELETE_MESSAGE: "7",
    READ_MESSAGE: "8",
    RELOAD: "10",
    LOGOUT: "12"
};

const SESSION_STORAGE_KEYS = [
    'name', 'id', 'tiktokid', 'coin', 'like', 'rank', 'bonus', 'exp', 'nextrank', 'points',
    'medal', 'benefitslist', 'token', 'pointusageistory', 'messagelist'
];

const ARRAY_STORAGE_KEYS = ['medal', 'benefitslist', 'pointusageistory', 'messagelist'];
const MIN_PASSWORD_LENGTH = 8;

// ナビゲーション定義（追加・変更はここだけで全画面に反映）
const NAV_ITEMS = [
    {
        id: 'goToHomePageButton',
        label: 'ホーム',
        href: 'main.html',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>'
    },
    {
        id: 'goToUsePointPageButton',
        label: 'ポイント利用',
        href: 'use-point.html',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>'
    },
    {
        id: 'goToUsedPointsPageButton',
        label: '利用履歴',
        href: 'used-points.html',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'
    },
    {
        id: 'goToMessagesPageButton',
        label: 'メッセージ',
        href: 'message.html',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>'
    },
    {
        id: 'goToChangePassPageButton',
        label: 'パスワード',
        href: 'change-password.html',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
    },
    {
        id: 'goToContactPageButton',
        label: 'お問い合わせ',
        href: 'contact.html',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
    }
];

document.addEventListener('DOMContentLoaded', async () => {
    const userData = getUserDataFromSession();

    // 未ログイン時は独自モーダル表示後にログイン画面へ強制リダイレクト
    if (!userData.id || !userData.token) {
        await redirectToLogin('ログインが確認できませんでした。再度ログインしてください。', {
            title: 'ログインが必要です',
            type: 'error',
            confirmText: 'ログイン画面へ'
        });
        return;
    }

    // 共通ヘッダー・ステータス・ローディングの生成と反映
    renderCommonLayout();
    updateUserDisplay(userData);
    setupCommonEventListeners();
    setupPasswordToggles_();

    // 各ページ固有機能の自動初期化
    if (document.getElementById('homeDashboard')) initHomePage();
    if (document.getElementById('contactForm')) initContactPage();
    if (document.getElementById('changePasswordForm')) initChangePasswordPage();
    if (document.getElementById('usePointForm')) initUsePointPage();
    if (document.getElementById('pointuselist')) initUsedPointsPage();
    if (document.getElementById('messagelist')) initMessagePage();
});

/* ==========================================================================
   共通ユーティリティ・データパーサー・API通信
   ========================================================================== */
async function hashPasswordClient_(plainPassword) {
    const encoder = new TextEncoder();
    const data = encoder.encode(plainPassword);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function getUserDataFromSession() {
    const userData = {};
    SESSION_STORAGE_KEYS.forEach(key => {
        userData[key] = sessionStorage.getItem(key);
    });
    return userData;
}

function saveSessionData(dataObj) {
    SESSION_STORAGE_KEYS.forEach(key => {
        const val = dataObj[key];
        if (val !== undefined && val !== null) {
            if (ARRAY_STORAGE_KEYS.includes(key) && Array.isArray(val)) {
                sessionStorage.setItem(key, JSON.stringify(val));
            } else {
                sessionStorage.setItem(key, String(val));
            }
        } else {
            sessionStorage.removeItem(key);
        }
    });
}

function getArrayFromSession(key) {
    const raw = sessionStorage.getItem(key);
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
    } catch (_) {
        // 旧形式（カンマ区切り）へのフォールバック
    }
    return raw.split(',').map(item => item.trim()).filter(item => item !== '');
}

function parseBenefitItems_() {
    const rawBenefits = getArrayFromSession('benefitslist');
    if (rawBenefits.length === 0) return [];
    if (Array.isArray(rawBenefits[0])) return rawBenefits;
    return Array.from(
        { length: Math.floor(rawBenefits.length / 6) },
        (_, i) => rawBenefits.slice(i * 6, i * 6 + 6)
    );
}

function parsePointHistory_() {
    const flatHistory = getArrayFromSession('pointusageistory');
    const rows = [];
    for (let i = 0; i < flatHistory.length; i += 3) {
        if (flatHistory.slice(i, i + 3).length === 3) {
            rows.push(flatHistory.slice(i, i + 3));
        }
    }
    return rows;
}

/**
 * メッセージ一覧を統一オブジェクト配列へ変換（新オブジェクト形式・旧5要素フラット形式両対応）
 * @return {Array<{id: string, date: string, category: string, title: string, content: string, isRead: boolean}>}
 */
function parseMessages_() {
    const rawMessages = getArrayFromSession('messagelist');
    if (rawMessages.length === 0) return [];

    // 新形式：オブジェクト配列
    if (typeof rawMessages[0] === 'object' && rawMessages[0] !== null && !Array.isArray(rawMessages[0])) {
        return rawMessages.map(m => ({
            id: String(m.id ?? ''),
            date: String(m.date ?? ''),
            category: String(m.category ?? ''),
            title: String(m.title ?? ''),
            content: String(m.content ?? ''),
            isRead: Boolean(m.isRead)
        }));
    }

    // 旧形式：5要素フラット配列への後方互換フォールバック
    const messages = [];
    for (let i = 0; i < rawMessages.length; i += 5) {
        const chunk = rawMessages.slice(i, i + 5);
        if (chunk.length === 5) {
            messages.push({
                id: String(chunk[0] ?? ''),
                date: String(chunk[1] ?? ''),
                category: String(chunk[2] ?? ''),
                title: String(chunk[3] ?? ''),
                content: String(chunk[4] ?? ''),
                isRead: false
            });
        }
    }
    return messages;
}

function getUnreadMessageCount_() {
    return parseMessages_().filter(m => !m.isRead).length;
}

/**
 * メッセージ閲覧時に sessionStorage 上でも即座に既読フラグを更新し、ナビバッジを同期
 */
function markMessageReadInSession_(msgId) {
    const messages = parseMessages_();
    let changed = false;
    const updated = messages.map(m => {
        if (String(m.id) === String(msgId) && !m.isRead) {
            changed = true;
            return { ...m, isRead: true };
        }
        return m;
    });
    if (changed) {
        sessionStorage.setItem('messagelist', JSON.stringify(updated));
        updateMessageNavBadge_();
    }
    return changed;
}

function parseNumericValue_(val) {
    if (val === undefined || val === null || val === '') return NaN;
    const cleaned = String(val).replace(/,/g, '').replace(/[^0-9.-]/g, '');
    return cleaned === '' ? NaN : Number(cleaned);
}

function setupPasswordToggles_() {
    document.querySelectorAll('.password-toggle').forEach(btn => {
        const targetId = btn.getAttribute('data-target');
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input) return;

        btn.addEventListener('click', () => {
            const isHidden = input.type === 'password';
            input.type = isHidden ? 'text' : 'password';
            btn.classList.toggle('is-visible', isHidden);
            btn.setAttribute('aria-label', isHidden ? 'パスワードを隠す' : 'パスワードを表示');
        });
    });
}

function setLoading(isLoading) {
    const loading = document.getElementById('loading');
    if (loading) loading.style.display = isLoading ? 'block' : 'none';

    const messageTable = document.getElementById('messagelist');
    if (messageTable) {
        messageTable.style.pointerEvents = isLoading ? 'none' : '';
    }

    const currentFile = window.location.pathname.split('/').pop() || 'main.html';
    document.querySelectorAll('button, input, select, textarea').forEach(el => {
        const navItem = NAV_ITEMS.find(item => item.id === el.id);
        if (navItem && navItem.href === currentFile) {
            el.disabled = true; // 現在ページのナビボタンは常に無効
        } else if (el.dataset.permanentlyDisabled === 'true') {
            el.disabled = true;
        } else {
            el.disabled = isLoading;
        }
    });
}

async function redirectToLogin(alertMessage, options = {}) {
    SESSION_STORAGE_KEYS.forEach(key => sessionStorage.removeItem(key));
    if (alertMessage) {
        await showCustomModal({
            title: options.title || 'お知らせ',
            type: options.type || 'error',
            bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(String(alertMessage))}</p>`,
            confirmText: options.confirmText || 'OK'
        });
    }
    window.location.href = 'login.html';
}

async function postToGas(payloadObj) {
    setLoading(true);
    try {
        const params = new URLSearchParams(payloadObj);
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params
        });

        if (!response.ok) {
            setLoading(false);
            await redirectToLogin(`サーバー通信エラー(${response.status}): 再度ログインしてください。`, {
                title: '通信エラー',
                type: 'error',
                confirmText: 'ログイン画面へ'
            });
            return null;
        }

        const result = await response.json();

        if (result.status === "MAINTENANCE") {
            setLoading(false);
            await showCustomModal({
                title: 'メンテナンスのお知らせ',
                type: 'error',
                bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || '現在メンテナンス中です。')}</p>`,
                confirmText: 'OK'
            });
            window.location.href = 'maintenance.html';
            return null;
        }
        if (["TOKEN_ERROR", "ID_ERROR", "ID_NOT_FOUND"].includes(result.status)) {
            setLoading(false);
            await redirectToLogin(result.message || 'セッションの有効期限が切れました。再度ログインしてください。', {
                title: '認証エラー',
                type: 'error',
                confirmText: 'ログイン画面へ'
            });
            return null;
        }
        return result;

    } catch (error) {
        setLoading(false);
        await showCustomModal({
            title: '通信エラー',
            type: 'error',
            bodyHtml: '<p style="margin:0;">通信中にエラーが発生しました。しばらくしてから再度お試しください。</p>',
            confirmText: '閉じる'
        });
        return null;
    } finally {
        setLoading(false);
    }
}

/**
 * 共通の最新データ再取得（ヘッダ「更新」ボタン・残高不足時の更新ボタン共通）
 */
async function reloadUserData_() {
    const userData = getUserDataFromSession();
    const result = await postToGas({
        id: userData.id,
        token: userData.token,
        valueFlag: VALUE_FLAG.RELOAD
    });
    if (!result) return;

    if (result.status === "SUCCESS" && result.data) {
        saveSessionData(result.data);
        window.location.reload();
    } else {
        await showCustomModal({
            title: 'お知らせ',
            type: 'error',
            bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || 'ユーザーデータが取得できませんでした。')}</p>`,
            confirmText: '閉じる'
        });
    }
}

/**
 * サーバー側トークンを無効化してからログアウトする
 */
async function performLogout_() {
    const userData = getUserDataFromSession();
    if (userData.id && userData.token) {
        setLoading(true);
        try {
            await fetch(API_URL, {
                method: "POST",
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    id: userData.id,
                    token: userData.token,
                    valueFlag: VALUE_FLAG.LOGOUT
                })
            });
        } catch (_) {
            // 通信失敗時でもクライアント側のセッション破棄は確実に実行する
        } finally {
            setLoading(false);
        }
    }
    await redirectToLogin('');
}

/* ==========================================================================
   共通レイアウト生成＆ステータス描画
   ========================================================================== */
function renderCommonLayout() {
    const headerContainer = document.getElementById('commonHeader');
    const currentFile = window.location.pathname.split('/').pop() || 'main.html';
    const unreadCount = getUnreadMessageCount_();

    if (headerContainer) {
        const navHtml = NAV_ITEMS.map(item => {
            const isCurrent = currentFile === item.href;
            const badgeHtml = (item.id === 'goToMessagesPageButton' && unreadCount > 0)
                ? `<span class="nav-badge" aria-label="未読${unreadCount}件">${unreadCount > 99 ? '99+' : unreadCount}</span>`
                : '';
            return `
                <li>
                    <button type="button" class="action-button${isCurrent ? ' active' : ''}" id="${item.id}"${isCurrent ? ' disabled aria-current="page"' : ''}>
                        ${item.icon}
                        <span>${item.label}</span>
                        ${badgeHtml}
                    </button>
                </li>
            `;
        }).join('');

        headerContainer.innerHTML = `
            <div class="button-container">
                <button type="button" id="refreshButton" class="btn-topbar" title="最新データに更新">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
                    <span class="btn-label">更新</span>
                </button>
                <button type="button" id="LogoutButton" class="btn-topbar btn-topbar-danger" title="ログアウト">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                    <span class="btn-label">ログアウト</span>
                </button>
            </div>

            <section id="userStatusArea" aria-labelledby="userStatusHeading">
                <h2 id="userStatusHeading" class="visually-hidden">ユーザーステータス</h2>

                <div class="status-hero">
                    <div class="profile-block">
                        <div class="profile-avatar" id="UserAvatar" aria-hidden="true">U</div>
                        <div class="profile-meta">
                            <div class="profile-name-row">
                                <p class="profile-name" id="UserName"></p>
                                <span class="rank-pill" id="RankBadge">
                                    <span>ランク</span>
                                    <span id="Rank"></span>
                                </span>
                            </div>
                            <p class="profile-handle">TikTok ID：<span id="TIkTokID"></span></p>
                        </div>
                    </div>

                    <div class="points-hero-card" id="PointCard">
                        <span class="points-hero-label">残りポイント</span>
                        <div class="points-hero-value-row">
                            <span class="points-hero-value" id="Point"></span>
                            <span class="points-hero-unit">pt</span>
                        </div>
                    </div>
                </div>

                <div class="status-kpi-grid">
                    <p class="status-item">
                        <span class="status-label">総EXP</span>
                        <span class="status-value" id="ExperiencePoints"></span>
                    </p>
                    <p class="status-item">
                        <span class="status-label">次のランクまで</span>
                        <span class="status-value" id="NextRank"></span>
                    </p>
                    <p class="status-item">
                        <span class="status-label">総コイン数</span>
                        <span class="status-value" id="Coin"></span>
                    </p>
                    <p class="status-item">
                        <span class="status-label">総いいね数</span>
                        <span class="status-value" id="Like"></span>
                    </p>
                    <p class="status-item">
                        <span class="status-label">ボーナスEXP</span>
                        <span class="status-value" id="Bonus"></span>
                    </p>
                </div>

                <div id="MedalCollection" class="medal-area">
                    <div class="medal-area-header">
                        <h3 class="subsection-title">獲得メダル</h3>
                    </div>
                    <div id="MedalList" class="medal-list"></div>
                </div>
            </section>

            <nav id="userActions" aria-label="ユーザー操作メニュー">
                <h2 class="visually-hidden">操作メニュー</h2>
                <ul class="action-list">${navHtml}</ul>
            </nav>
        `;
    }

    if (!document.getElementById('loading')) {
        const loadingDiv = document.createElement('div');
        loadingDiv.id = 'loading';
        loadingDiv.setAttribute('role', 'status');
        loadingDiv.setAttribute('aria-live', 'polite');
        loadingDiv.innerHTML = `<div class="loading-card"><div class="spinner"></div><p>処理中...</p></div>`;
        document.body.appendChild(loadingDiv);
    }
}

function updateUserDisplay(userData) {
    const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val || '';
    };

    const setStatusItem = (id, val) => {
        const el = document.getElementById(id);
        if (!el) return;
        const container = el.closest('.status-item');
        if (container) {
            container.style.display = val ? 'flex' : 'none';
        }
        el.textContent = val || '';
    };

    setText('UserName', userData.name);
    setText('TIkTokID', userData.tiktokid);

    const avatarEl = document.getElementById('UserAvatar');
    if (avatarEl) {
        const trimmedName = String(userData.name || userData.tiktokid || 'U').trim();
        avatarEl.textContent = trimmedName ? Array.from(trimmedName)[0].toUpperCase() : 'U';
    }

    // ランク表示＆特別ランク ★ スタイル
    const rankEl = document.getElementById('Rank');
    const rankBadge = document.getElementById('RankBadge');
    if (rankEl && rankBadge) {
        if (userData.rank) {
            rankEl.textContent = userData.rank;
            rankBadge.style.display = 'inline-flex';
            rankBadge.classList.toggle('is-star', userData.rank === '★');
        } else {
            rankBadge.style.display = 'none';
        }
    }

    // 残りポイント
    const pointEl = document.getElementById('Point');
    const pointCard = document.getElementById('PointCard');
    if (pointEl && pointCard) {
        if (userData.points !== null && userData.points !== undefined && userData.points !== '') {
            pointEl.textContent = userData.points;
            pointCard.style.display = 'flex';
        } else {
            pointCard.style.display = 'none';
        }
    }

    setStatusItem('ExperiencePoints', userData.exp);
    setStatusItem('NextRank', userData.nextrank);
    setStatusItem('Coin', userData.coin);
    setStatusItem('Like', userData.like);
    setStatusItem('Bonus', userData.bonus);

    // メダル描画
    const medalContainer = document.getElementById('MedalCollection');
    const medalList = document.getElementById('MedalList');
    if (medalContainer && medalList) {
        medalList.innerHTML = '';
        const medalUrls = getArrayFromSession('medal');

        if (medalUrls.length > 0) {
            medalUrls.forEach(url => {
                const chip = document.createElement('div');
                chip.className = 'medal-chip';
                const img = document.createElement('img');
                img.src = url;
                img.width = 36;
                img.height = 36;
                img.alt = '獲得メダル';
                img.loading = 'lazy';
                img.classList.add('dynamic-medal');
                chip.appendChild(img);
                medalList.appendChild(chip);
            });
            medalContainer.style.display = 'block';
        } else {
            medalContainer.style.display = 'none';
        }
    }
}

function updateMessageNavBadge_() {
    const msgBtn = document.getElementById('goToMessagesPageButton');
    if (!msgBtn) return;
    const unreadCount = getUnreadMessageCount_();
    let badge = msgBtn.querySelector('.nav-badge');
    if (unreadCount > 0) {
        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'nav-badge';
            msgBtn.appendChild(badge);
        }
        badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
        badge.setAttribute('aria-label', `未読${unreadCount}件`);
    } else if (badge) {
        badge.remove();
    }
}

function setupCommonEventListeners() {
    const refreshBtn = document.getElementById('refreshButton');
    const logoutBtn = document.getElementById('LogoutButton');

    if (refreshBtn) {
        refreshBtn.addEventListener('click', reloadUserData_);
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', performLogout_);
    }

    NAV_ITEMS.forEach(item => {
        const btn = document.getElementById(item.id);
        if (btn && !btn.disabled) {
            btn.addEventListener('click', () => {
                window.location.href = item.href;
            });
        }
    });
}

/* ==========================================================================
   独自モーダルヘルパー（確認・結果通知）
   ========================================================================== */
function showCustomModal({
    title,
    type = 'default',
    bodyHtml,
    confirmText = 'OK',
    cancelText = null,
    wide = false,
    danger = false
}) {
    return new Promise((resolve) => {
        const existing = document.getElementById('customAppModal');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'customAppModal';
        overlay.className = 'custom-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');

        const boxClass = wide ? 'custom-modal-box is-wide' : 'custom-modal-box';
        const headerClass = type === 'success' ? ' is-success' : type === 'error' ? ' is-error' : '';
        const cancelBtnHtml = cancelText
            ? `<button type="button" class="modal-btn modal-btn-cancel" id="modalCancelBtn">${cancelText}</button>`
            : '';
        const confirmBtnClass = danger
            ? 'modal-btn modal-btn-danger'
            : (cancelText ? 'modal-btn modal-btn-primary' : 'modal-btn modal-btn-ok');

        overlay.innerHTML = `
            <div class="${boxClass}">
                <div class="custom-modal-header${headerClass}">${escapeHtml_(title)}</div>
                <div class="custom-modal-body">${bodyHtml}</div>
                <div class="custom-modal-footer">
                    ${cancelBtnHtml}
                    <button type="button" class="${confirmBtnClass}" id="modalConfirmBtn">${confirmText}</button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);

        const close = (result) => {
            document.removeEventListener('keydown', onKeyDown);
            overlay.remove();
            resolve(result);
        };

        const onKeyDown = (e) => {
            if (e.key === 'Escape') close(false);
        };
        document.addEventListener('keydown', onKeyDown);

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay && cancelText) close(false);
        });

        const cancelBtn = document.getElementById('modalCancelBtn');
        if (cancelBtn) cancelBtn.addEventListener('click', () => close(false));

        const confirmBtn = document.getElementById('modalConfirmBtn');
        confirmBtn.addEventListener('click', () => close(true));
        confirmBtn.focus();
    });
}

function escapeHtml_(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/* ==========================================================================
0. ホームダッシュボード (main.html)
   ========================================================================== */
function initHomePage() {
    const userData = getUserDataFromSession();
    const history = parsePointHistory_();
    const benefits = parseBenefitItems_().filter(
        item => item[0] && item[1] && item[2] !== undefined && !isNaN(Number(item[2]))
    );
    const currentPoints = parseNumericValue_(userData.points);
    const sentReadIds = new Set();

    const updateHomeMessageSummary = () => {
        const messages = parseMessages_();
        const unreadCount = messages.filter(m => !m.isRead).length;
        const messagesSummary = document.getElementById('homeMessagesSummary');
        if (messagesSummary) {
            if (unreadCount > 0) {
                messagesSummary.textContent = `未読 ${unreadCount} 件（全 ${messages.length} 件）`;
            } else if (messages.length > 0) {
                messagesSummary.textContent = `全 ${messages.length} 件（未読なし）`;
            } else {
                messagesSummary.textContent = '新しいメッセージはありません';
            }
        }
    };

    const benefitsSummary = document.getElementById('homeBenefitsSummary');
    if (benefitsSummary) {
        benefitsSummary.textContent = benefits.length > 0
            ? `現在 ${benefits.length} 件の特典が利用可能`
            : '現在利用可能な特典はありません';
    }
    const historySummary = document.getElementById('homeHistorySummary');
    if (historySummary) {
        historySummary.textContent = history.length > 0
            ? `直近 ${history.length} 件の履歴を確認`
            : '利用履歴はまだありません';
    }

    // 1. 最新メッセージ（最大3件・未読強調＋リアルタイム既読反映）
    const renderHomeMessages = () => {
        const messages = parseMessages_();
        updateHomeMessageSummary();
        const recentMessagesEl = document.getElementById('homeRecentMessages');
        if (!recentMessagesEl) return;

        if (messages.length === 0) {
            recentMessagesEl.innerHTML = '<div class="home-empty-state">現在、新しいメッセージはありません。</div>';
            return;
        }

        recentMessagesEl.innerHTML = '';
        messages.slice(0, 3).forEach(msg => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `home-list-item is-clickable${msg.isRead ? '' : ' is-unread'}`;
            btn.innerHTML = `
                <div class="home-item-main">
                    <div class="home-item-title">
                        ${msg.isRead ? '' : '<span class="unread-dot" aria-label="未読"></span>'}
                        <span>${escapeHtml_(msg.title || '（無題）')}</span>
                    </div>
                    <div class="home-item-meta">
                        <span>${escapeHtml_(msg.date)}</span>
                        ${msg.category ? `<span class="category-badge">${escapeHtml_(msg.category)}</span>` : ''}
                        ${msg.isRead ? '' : '<span class="unread-pill">未読</span>'}
                    </div>
                </div>
                <span class="quick-card-arrow" aria-hidden="true">›</span>
            `;
            btn.addEventListener('click', () => {
                if (!msg.isRead && !sentReadIds.has(String(msg.id))) {
                    sentReadIds.add(String(msg.id));
                    fetch(API_URL, {
                        method: "POST",
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({
                            userName: userData.name,
                            id: userData.id,
                            rowNumber: msg.id,
                            token: userData.token,
                            valueFlag: VALUE_FLAG.READ_MESSAGE
                        })
                    }).catch(() => {});
                }
                if (markMessageReadInSession_(msg.id)) {
                    renderHomeMessages();
                }

                showCustomModal({
                    title: msg.title || 'メッセージ詳細',
                    bodyHtml: `
                        <div class="modal-summary-card">
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">日付</span>
                                <span class="modal-summary-value">${escapeHtml_(msg.date)}</span>
                            </div>
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">カテゴリ</span>
                                <span class="modal-summary-value">${escapeHtml_(msg.category)}</span>
                            </div>
                        </div>
                        <div class="modal-message-body">${escapeHtml_(msg.content)}</div>
                    `,
                    confirmText: '閉じる',
                    wide: true
                });
            });
            recentMessagesEl.appendChild(btn);
        });
    };
    renderHomeMessages();

    // 2. 最近の利用履歴（最大3件）
    const recentHistoryEl = document.getElementById('homeRecentHistory');
    if (recentHistoryEl) {
        if (history.length === 0) {
            recentHistoryEl.innerHTML = '<div class="home-empty-state">ポイント利用履歴はまだありません。</div>';
        } else {
            recentHistoryEl.innerHTML = '';
            history.slice(0, 3).forEach(([date, name, status]) => {
                const statusText = String(status || '').trim();
                const row = document.createElement('div');
                row.className = 'home-list-item';
                row.innerHTML = `
                    <div class="home-item-main">
                        <div class="home-item-title">${escapeHtml_(name || '')}</div>
                        <div class="home-item-meta"><span>${escapeHtml_(date || '')}</span></div>
                    </div>
                    ${statusText ? `<span class="status-badge status-${escapeHtml_(statusText)}">${escapeHtml_(statusText)}</span>` : ''}
                `;
                recentHistoryEl.appendChild(row);
            });
        }
    }

    // 3. 利用可能な特典ピックアップ（最大4件）
    const featuredBenefitsEl = document.getElementById('homeFeaturedBenefits');
    if (featuredBenefitsEl) {
        if (benefits.length === 0) {
            featuredBenefitsEl.innerHTML = '<div class="home-empty-state">現在、利用可能な特典はありません。</div>';
        } else {
            featuredBenefitsEl.innerHTML = '';
            benefits.slice(0, 4).forEach(item => {
                const itemId = String(item[0]);
                const title = String(item[1]);
                const cost = Number(item[2]);
                const desc = item[3] ? String(item[3]) : '';
                const remaining = item[5] !== undefined ? String(item[5]).trim() : '';

                let statusBadgeHtml = '';
                if (remaining !== '') {
                    statusBadgeHtml = `<span class="benefit-tag is-limited">残り ${escapeHtml_(remaining)} 枠</span>`;
                } else if (!isNaN(currentPoints)) {
                    statusBadgeHtml = currentPoints >= cost
                        ? '<span class="benefit-tag is-available">交換可能</span>'
                        : '<span class="benefit-tag is-shortage">ポイント不足</span>';
                }

                const card = document.createElement('a');
                card.className = 'benefit-card';
                card.href = `use-point.html?item=${encodeURIComponent(itemId)}`;
                card.innerHTML = `
                    <div>
                        <div class="benefit-card-top">
                            <h3 class="benefit-card-title">${escapeHtml_(title)}</h3>
                        </div>
                        ${desc ? `<p class="benefit-card-desc">${escapeHtml_(desc)}</p>` : ''}
                    </div>
                    <div class="benefit-card-footer">
                        <span class="benefit-cost">${cost.toLocaleString()} pt</span>
                        ${statusBadgeHtml}
                    </div>
                `;
                featuredBenefitsEl.appendChild(card);
            });
        }
    }
}

/* ==========================================================================
1. お問い合わせ (contact.html)
   ========================================================================== */
function initContactPage() {
    const messageInput = document.getElementById('messageInput');
    const submitBtn = document.getElementById('SubmitButton');
    const charCounter = document.getElementById('contactCharCount');

    const updateCount = () => {
        if (charCounter) {
            charCounter.textContent = `${messageInput.value.length.toLocaleString()} 文字`;
        }
    };
    messageInput.addEventListener('input', updateCount);
    updateCount();

    submitBtn.addEventListener('click', async () => {
        const content = messageInput.value.trim();
        if (!content) {
            await showCustomModal({
                title: '入力確認',
                type: 'error',
                bodyHtml: '<p style="margin:0;">内容を入力してください。</p>',
                confirmText: '閉じる'
            });
            messageInput.focus();
            return;
        }

        const userData = getUserDataFromSession();
        const result = await postToGas({
            userName: userData.name,
            id: userData.id,
            main: content,
            token: userData.token,
            valueFlag: VALUE_FLAG.CONTACT
        });

        if (!result) return;
        const isSuccess = result.status === "SUCCESS";
        if (isSuccess) {
            messageInput.value = "";
            updateCount();
        }
        await showCustomModal({
            title: isSuccess ? '送信完了' : 'お知らせ',
            type: isSuccess ? 'success' : 'error',
            bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || (isSuccess ? 'お問い合わせを送信しました。' : '送信に失敗しました。'))}</p>`,
            confirmText: 'OK'
        });
    });
}

/* ==========================================================================
2. パスワード変更 (change-password.html)
   ========================================================================== */
function initChangePasswordPage() {
    const form = document.getElementById('changePasswordForm');
    const newPassInput = document.getElementById('newPassInput');
    const confirmInput = document.getElementById('confirmNewPass');
    const checkLenEl = document.getElementById('checkPassLength');
    const checkMatchEl = document.getElementById('checkPassMatch');
    if (!form || !newPassInput || !confirmInput) return;

    const updateChecklist = () => {
        const p1 = newPassInput.value;
        const p2 = confirmInput.value;
        if (checkLenEl) checkLenEl.classList.toggle('is-passed', p1.length >= MIN_PASSWORD_LENGTH);
        if (checkMatchEl) checkMatchEl.classList.toggle('is-passed', p1.length > 0 && p1 === p2);
    };
    newPassInput.addEventListener('input', updateChecklist);
    confirmInput.addEventListener('input', updateChecklist);

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const newPass = newPassInput.value;
        const confirmPass = confirmInput.value;

        if (newPass.length < MIN_PASSWORD_LENGTH) {
            await showCustomModal({
                title: '入力確認',
                type: 'error',
                bodyHtml: `<p style="margin:0;">新しいパスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください。</p>`,
                confirmText: '閉じる'
            });
            newPassInput.focus();
            return;
        }
        if (newPass !== confirmPass) {
            await showCustomModal({
                title: '入力確認',
                type: 'error',
                bodyHtml: '<p style="margin:0;">新しいパスワードと確認用のパスワードが一致しません。</p>',
                confirmText: '閉じる'
            });
            confirmInput.value = "";
            updateChecklist();
            confirmInput.focus();
            return;
        }

        const userData = getUserDataFromSession();
        const hashedNewPass = await hashPasswordClient_(newPass);

        const result = await postToGas({
            id: userData.id,
            passWord: hashedNewPass,
            token: userData.token,
            valueFlag: VALUE_FLAG.CHANGE_PASS
        });

        if (!result) return;
        if (result.status === "SUCCESS") {
            await redirectToLogin(
                result.message || 'パスワードを変更しました。新しいパスワードで再度ログインしてください。',
                {
                    title: 'パスワード変更完了',
                    type: 'success',
                    confirmText: 'ログイン画面へ'
                }
            );
        } else {
            await showCustomModal({
                title: 'お知らせ',
                type: 'error',
                bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || 'パスワードの変更に失敗しました。')}</p>`,
                confirmText: '閉じる'
            });
        }
    });
}

/* ==========================================================================
3. ポイント利用 (use-point.html)
   ========================================================================== */
function initUsePointPage() {
    const selectEl = document.getElementById('usePointList');
    const descEl = document.getElementById('whatIsThis');
    const noticeEl = document.getElementById('notice');
    const submitBtn = document.getElementById('SubmitButton');
    const detailsArea = document.getElementById('itemDetailsArea');
    const metaBar = document.getElementById('itemMetaBar');
    const costEl = document.getElementById('selectedItemCost');
    const afterPointsEl = document.getElementById('selectedAfterPoints');
    const emptyHintEl = document.getElementById('itemEmptyHint');
    const shortageBox = document.getElementById('shortageRefreshBox');
    const inlineRefreshBtn = document.getElementById('inlineRefreshPointsBtn');

    if (inlineRefreshBtn) {
        inlineRefreshBtn.addEventListener('click', reloadUserData_);
    }

    let remainingEl = document.getElementById('remainingSlots');
    if (!remainingEl && detailsArea) {
        remainingEl = document.createElement('div');
        remainingEl.id = 'remainingSlots';
        remainingEl.className = 'item-remaining';
        remainingEl.style.display = 'none';
        detailsArea.insertBefore(remainingEl, descEl);
    }

    const benefitItems = parseBenefitItems_();

    while (selectEl.options.length > 1) {
        selectEl.remove(1);
    }

    if (benefitItems.length > 0) {
        benefitItems.forEach(item => {
            if (item[0] && item[1] && item[2] !== undefined && !isNaN(Number(item[2]))) {
                const option = document.createElement('option');
                const remaining = item[5] !== undefined ? String(item[5]).trim() : '';
                const cost = Number(item[2]);
                option.value = `${item[0]},${item[2]}`;
                option.textContent = remaining !== ''
                    ? `${item[1]}（${cost.toLocaleString()} pt・残り ${remaining} 枠）`
                    : `${item[1]}（${cost.toLocaleString()} pt）`;
                selectEl.appendChild(option);
            }
        });
    } else {
        const option = document.createElement('option');
        option.value = "";
        option.textContent = "利用可能な特典はありません";
        option.disabled = true;
        selectEl.appendChild(option);
        selectEl.disabled = true;
        selectEl.dataset.permanentlyDisabled = 'true';
    }

    const updateDetailsView = (selectedValue) => {
        if (remainingEl) {
            remainingEl.textContent = "";
            remainingEl.style.display = 'none';
        }
        if (shortageBox) shortageBox.style.display = 'none';
        descEl.textContent = "";
        noticeEl.textContent = "";

        const selectedId = String(selectedValue || '').split(',')[0];
        const found = benefitItems.find(item => String(item[0]) === selectedId);

        if (!found) {
            if (detailsArea) detailsArea.classList.add('is-empty');
            if (metaBar) metaBar.style.display = 'none';
            if (emptyHintEl) emptyHintEl.style.display = 'block';
            return;
        }

        if (detailsArea) detailsArea.classList.remove('is-empty');
        if (emptyHintEl) emptyHintEl.style.display = 'none';

        const cost = Number(found[2]);
        const userData = getUserDataFromSession();
        const currentPoints = parseNumericValue_(userData.points);
        const afterPoints = !isNaN(currentPoints) ? currentPoints - cost : null;

        if (metaBar && costEl && afterPointsEl) {
            metaBar.style.display = 'grid';
            costEl.textContent = `${cost.toLocaleString()} pt`;
            if (afterPoints !== null) {
                const isShortage = afterPoints < 0;
                afterPointsEl.textContent = isShortage
                    ? `${afterPoints.toLocaleString()} pt（ポイント不足）`
                    : `${afterPoints.toLocaleString()} pt`;
                afterPointsEl.classList.toggle('is-negative', isShortage);
                if (shortageBox) shortageBox.style.display = isShortage ? 'flex' : 'none';
            } else {
                afterPointsEl.textContent = '-';
                afterPointsEl.classList.remove('is-negative');
            }
        }

        const remaining = found[5] !== undefined ? String(found[5]).trim() : '';
        if (remainingEl && remaining !== '') {
            remainingEl.textContent = `先着特典：残りあと ${remaining} 枠`;
            remainingEl.style.display = 'inline-flex';
        }
        descEl.textContent = found[3] ? String(found[3]) : "詳細情報が不足しています。";
        noticeEl.textContent = found[4] ? String(found[4]) : "";
    };

    selectEl.addEventListener('change', (event) => {
        updateDetailsView(event.target.value);
    });

    // ホーム画面の特典カードから ?item=ID で遷移してきた場合は自動選択
    const preselectId = new URLSearchParams(window.location.search).get('item');
    if (preselectId) {
        const matchedOption = Array.from(selectEl.options).find(
            opt => opt.value.split(',')[0] === preselectId
        );
        if (matchedOption) {
            selectEl.value = matchedOption.value;
            updateDetailsView(matchedOption.value);
        }
    }

    submitBtn.addEventListener('click', async () => {
        const selectedValue = selectEl.value;
        if (!selectedValue || selectedValue === "選択してください") {
            await showCustomModal({
                title: '入力確認',
                type: 'error',
                bodyHtml: '<p style="margin:0;">利用項目を選択してください。</p>',
                confirmText: '閉じる'
            });
            selectEl.focus();
            return;
        }

        const [itemId, costStr] = selectedValue.split(',');
        const cost = Number(costStr);
        const foundItem = benefitItems.find(item => String(item[0]) === String(itemId));
        const itemTitle = foundItem ? String(foundItem[1]) : selectEl.options[selectEl.selectedIndex].text;
        const remaining = (foundItem && foundItem[5] !== undefined) ? String(foundItem[5]).trim() : '';

        const userData = getUserDataFromSession();
        const currentPoints = parseNumericValue_(userData.points);
        const afterPoints = !isNaN(currentPoints) ? currentPoints - cost : null;

        const remainingRowHtml = remaining !== ''
            ? `<div class="modal-summary-row">
                   <span class="modal-summary-label">現在の残り枠数</span>
                   <span class="modal-summary-value highlight">あと ${escapeHtml_(remaining)} 枠</span>
               </div>`
            : '';

        const afterPointsHtml = afterPoints !== null
            ? `<div class="modal-summary-row">
                   <span class="modal-summary-label">利用後の残りポイント</span>
                   <span class="modal-summary-value">${afterPoints.toLocaleString()} pt</span>
               </div>`
            : '';

        // 1. 利用確認モーダル
        const isConfirmed = await showCustomModal({
            title: 'ポイント利用の確認',
            bodyHtml: `
                <p style="margin:0;">下記の内容でポイントを使用しますか？</p>
                <div class="modal-summary-card">
                    <div class="modal-summary-row">
                        <span class="modal-summary-label">利用項目</span>
                        <span class="modal-summary-value">${escapeHtml_(itemTitle)}</span>
                    </div>
                    ${remainingRowHtml}
                    <div class="modal-summary-row">
                        <span class="modal-summary-label">利用ポイント</span>
                        <span class="modal-summary-value highlight">${cost.toLocaleString()} pt</span>
                    </div>
                    ${afterPointsHtml}
                </div>
                <ul class="modal-notes">
                    <li>利用項目が抽選の場合、当選しなかった場合もポイントは消費されます。</li>
                    <li>一度利用したポイントは取り消しできません。</li>
                </ul>
            `,
            confirmText: '利用する',
            cancelText: 'キャンセル'
        });

        if (!isConfirmed) return;

        const result = await postToGas({
            id: userData.id,
            pointList: itemId,
            usePoints: costStr,
            token: userData.token,
            valueFlag: VALUE_FLAG.USE_POINT
        });

        if (!result) return;

        const isSuccess = result.status === "SUCCESS";
        const shouldReload = ["SUCCESS", "ITEM_NOT_FOUND", "TIMEOUT", "SHORTAGE"].includes(result.status);

        if (shouldReload) {
            if (result.points !== undefined) {
                sessionStorage.setItem('points', String(result.points));
            }
            if (Array.isArray(result.pointusageistory)) {
                sessionStorage.setItem('pointusageistory', JSON.stringify(result.pointusageistory));
            }
            if (Array.isArray(result.benefitslist)) {
                sessionStorage.setItem('benefitslist', JSON.stringify(result.benefitslist));
            }
            if (Array.isArray(result.messagelist)) {
                sessionStorage.setItem('messagelist', JSON.stringify(result.messagelist));
            }
        }

        // 2. 利用結果モーダル
        const newBalanceHtml = (isSuccess && result.points !== undefined)
            ? `<div class="modal-summary-card">
                   <div class="modal-summary-row">
                       <span class="modal-summary-label">現在の残りポイント</span>
                       <span class="modal-summary-value highlight">${Number(result.points).toLocaleString()} pt</span>
                   </div>
               </div>`
            : '';

        await showCustomModal({
            title: isSuccess ? 'ポイント利用完了' : 'お知らせ',
            type: isSuccess ? 'success' : 'error',
            bodyHtml: `
                <p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message)}</p>
                ${newBalanceHtml}
            `,
            confirmText: 'OK'
        });

        if (shouldReload) {
            window.location.reload();
        }
    });
}

/* ==========================================================================
4. ポイント利用履歴 (used-points.html)
   ========================================================================== */
function initUsedPointsPage() {
    const table = document.getElementById('pointuselist');
    if (!table) return;

    const tbody = table.tBodies[0] || table.createTBody();
    const countBadge = document.getElementById('historyCountBadge');
    const rows = parsePointHistory_();

    tbody.innerHTML = '';

    if (countBadge) {
        if (rows.length > 0) {
            countBadge.textContent = `${rows.length} 件`;
            countBadge.style.display = 'inline-flex';
        } else {
            countBadge.style.display = 'none';
        }
    }

    if (rows.length > 0) {
        rows.forEach(([date, name, status]) => {
            const tr = tbody.insertRow(-1);

            const dateCell = tr.insertCell(0);
            dateCell.setAttribute('data-label', '利用日');
            dateCell.textContent = date || '';

            const nameCell = tr.insertCell(1);
            nameCell.setAttribute('data-label', '項目名');
            nameCell.textContent = name || '';

            const statusCell = tr.insertCell(2);
            statusCell.setAttribute('data-label', '状態');
            const trimmedStatus = String(status || '').trim();
            if (trimmedStatus) {
                const badge = document.createElement('span');
                badge.className = `status-badge status-${trimmedStatus}`;
                badge.textContent = trimmedStatus;
                statusCell.appendChild(badge);
            }
        });
    } else {
        const cell = tbody.insertRow(-1).insertCell(0);
        cell.colSpan = 3;
        cell.className = 'empty-table-cell';
        cell.textContent = "ポイント利用履歴はありません。";
    }
}

/* ==========================================================================
5. メッセージ一覧 (message.html)
   ========================================================================== */
function initMessagePage() {
    const table = document.getElementById('messagelist');
    if (!table) return;

    const tbody = table.tBodies[0] || table.createTBody();
    const countBadge = document.getElementById('messageCountBadge');
    const userData = getUserDataFromSession();
    const sentReadIds = new Set();
    let isDeleting = false;

    const isAppBusy = () => {
        if (isDeleting) return true;
        const loading = document.getElementById('loading');
        if (loading && window.getComputedStyle(loading).display !== 'none') {
            return true;
        }
        return Boolean(document.getElementById('customAppModal'));
    };

    const renderMessageTable = () => {
        const messages = parseMessages_();
        const unreadCount = messages.filter(m => !m.isRead).length;
        tbody.innerHTML = '';
        updateMessageNavBadge_();

        if (countBadge) {
            if (messages.length > 0) {
                countBadge.textContent = unreadCount > 0
                    ? `未読 ${unreadCount} 件 / 全 ${messages.length} 件`
                    : `全 ${messages.length} 件`;
                countBadge.style.display = 'inline-flex';
            } else {
                countBadge.style.display = 'none';
            }
        }

        if (messages.length === 0) {
            const cell = tbody.insertRow(-1).insertCell(0);
            cell.colSpan = 4;
            cell.className = 'empty-table-cell';
            cell.textContent = "現在、新しいメッセージはありません。";
            return;
        }

        messages.forEach(msg => {
            const mainRow = tbody.insertRow(-1);
            mainRow.classList.add('message-header-row', msg.isRead ? 'is-read' : 'is-unread');

            const dateCell = mainRow.insertCell(0);
            dateCell.setAttribute('data-label', '日付');
            dateCell.textContent = msg.date;

            const categoryCell = mainRow.insertCell(1);
            categoryCell.setAttribute('data-label', 'カテゴリ');
            if (msg.category) {
                const catBadge = document.createElement('span');
                catBadge.className = 'category-badge';
                catBadge.textContent = msg.category;
                categoryCell.appendChild(catBadge);
            }

            const titleCell = mainRow.insertCell(2);
            titleCell.setAttribute('data-label', 'タイトル');
            titleCell.className = 'message-title-cell';
            titleCell.innerHTML = `
                <span class="message-title-wrap">
                    ${msg.isRead ? '' : '<span class="unread-dot" aria-label="未読"></span>'}
                    <span>${escapeHtml_(msg.title || '（無題）')}</span>
                    ${msg.isRead ? '' : '<span class="unread-pill">未読</span>'}
                </span>
            `;

            const actionCell = mainRow.insertCell(3);
            actionCell.setAttribute('data-label', '操作');
            const deleteBtn = document.createElement('button');
            deleteBtn.type = 'button';
            deleteBtn.textContent = '削除';
            deleteBtn.classList.add('btn-delete-message');

            deleteBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (isAppBusy()) return;

                const isConfirmed = await showCustomModal({
                    title: 'メッセージ削除の確認',
                    bodyHtml: `
                        <p style="margin:0;">このメッセージを削除してもよろしいですか？</p>
                        <div class="modal-summary-card">
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">日付</span>
                                <span class="modal-summary-value">${escapeHtml_(msg.date)}</span>
                            </div>
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">カテゴリ</span>
                                <span class="modal-summary-value">${escapeHtml_(msg.category)}</span>
                            </div>
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">タイトル</span>
                                <span class="modal-summary-value highlight">${escapeHtml_(msg.title || '（無題）')}</span>
                            </div>
                        </div>
                        <ul class="modal-notes">
                            <li>一度削除したメッセージは元に戻せません。</li>
                        </ul>
                    `,
                    confirmText: '削除する',
                    cancelText: 'キャンセル',
                    wide: true,
                    danger: true
                });

                if (!isConfirmed || isAppBusy()) return;

                isDeleting = true;
                table.style.pointerEvents = 'none';
                table.querySelectorAll('.btn-delete-message').forEach(btn => { btn.disabled = true; });

                try {
                    const result = await postToGas({
                        userName: userData.name,
                        id: userData.id,
                        rowNumber: msg.id,
                        token: userData.token,
                        valueFlag: VALUE_FLAG.DELETE_MESSAGE
                    });

                    if (!result) return;

                    if (result.status === "SUCCESS") {
                        if (Array.isArray(result.messagelist)) {
                            sessionStorage.setItem('messagelist', JSON.stringify(result.messagelist));
                            renderMessageTable();
                        }
                        await showCustomModal({
                            title: '削除完了',
                            type: 'success',
                            bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || 'メッセージを削除しました。')}</p>`,
                            confirmText: 'OK',
                            wide: true
                        });
                        if (!Array.isArray(result.messagelist)) {
                            window.location.reload();
                        }
                    } else {
                        await showCustomModal({
                            title: 'お知らせ',
                            type: 'error',
                            bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || '削除に失敗しました。')}</p>`,
                            confirmText: '閉じる',
                            wide: true
                        });
                    }
                } finally {
                    isDeleting = false;
                    table.style.pointerEvents = '';
                    table.querySelectorAll('.btn-delete-message').forEach(btn => { btn.disabled = false; });
                }
            });
            actionCell.appendChild(deleteBtn);

            // 行全体クリックで本文モーダル表示＆バックグラウンド既読送信＆即座に既読UI反映
            mainRow.addEventListener('click', () => {
                if (isAppBusy()) return;

                if (!msg.isRead && !sentReadIds.has(String(msg.id))) {
                    sentReadIds.add(String(msg.id));
                    fetch(API_URL, {
                        method: "POST",
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({
                            userName: userData.name,
                            id: userData.id,
                            rowNumber: msg.id,
                            token: userData.token,
                            valueFlag: VALUE_FLAG.READ_MESSAGE
                        })
                    }).catch(() => {});
                }

                if (markMessageReadInSession_(msg.id)) {
                    renderMessageTable();
                }

                showCustomModal({
                    title: msg.title || 'メッセージ詳細',
                    bodyHtml: `
                        <div class="modal-summary-card">
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">日付</span>
                                <span class="modal-summary-value">${escapeHtml_(msg.date)}</span>
                            </div>
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">カテゴリ</span>
                                <span class="modal-summary-value">${escapeHtml_(msg.category)}</span>
                            </div>
                        </div>
                        <div class="modal-message-body">${escapeHtml_(msg.content)}</div>
                    `,
                    confirmText: '閉じる',
                    wide: true
                });
            });
        });
    };

    renderMessageTable();
}
