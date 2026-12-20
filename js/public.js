const API_URL = "https://script.google.com/macros/s/AKfycbw5YDWhpOCvtgwlRo-Ki1Xv6yrs4q1QkNSlDkVl1c5EQsFC5LRJ7zy3tcpGoN8L18ywwA/exec";

const SESSION_STORAGE_KEYS = [
    'name', 'id', 'tiktokid', 'coin', 'like', 'rank', 'bonus', 'exp', 'nextrank', 'points',
    'medal', 'benefitslist', 'token', 'pointusageistory', 'messagelist'
];

const ARRAY_STORAGE_KEYS = ['medal', 'benefitslist', 'pointusageistory', 'messagelist'];
const MIN_PASSWORD_LENGTH = 8;

document.addEventListener('DOMContentLoaded', async () => {
    setupPasswordToggles_();

    // 1. トップページ (index.html) の初期化
    if (document.getElementById('mainNavigation')) {
        initIndexPage();
    }
    // 2. ログインページ (login.html) の初期化
    if (document.getElementById('LoginForm')) {
        initLoginPage();
    }
    // 3. 初回パスワード変更ページ (first-password.html) の初期化
    if (document.getElementById('firstPasswordForm')) {
        await initFirstPasswordPage();
    }
});

/**
 * パスワード表示・非表示トグルボタンの共通初期化
 */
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

/**
 * 文字列をSHA-256（16進数小文字）へハッシュ化（通信時の平文送信防止）
 */
async function hashPasswordClient_(plainPassword) {
    const encoder = new TextEncoder();
    const data = encoder.encode(plainPassword);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * APIレスポンスデータを sessionStorage へ安全に保存（配列はJSON化してカンマ崩れを防止）
 */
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

/**
 * 独自モーダルを表示してからセッションを破棄し、ログイン画面へ遷移する
 */
async function clearSessionAndRedirect(message, options = {}) {
    SESSION_STORAGE_KEYS.forEach(key => sessionStorage.removeItem(key));
    if (message) {
        await showCustomModal({
            title: options.title || 'お知らせ',
            type: options.type || 'error',
            bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(String(message))}</p>`,
            confirmText: options.confirmText || 'OK'
        });
    }
    window.location.href = 'login.html';
}

/* ==========================================================================
   独自モーダルヘルパー（app.js と同一仕様）
   ========================================================================== */
function showCustomModal({ title, type = 'default', bodyHtml, confirmText = 'OK', cancelText = null }) {
    return new Promise((resolve) => {
        const existing = document.getElementById('customAppModal');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'customAppModal';
        overlay.className = 'custom-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');

        const headerClass = type === 'success' ? ' is-success' : type === 'error' ? ' is-error' : '';
        const cancelBtnHtml = cancelText
            ? `<button type="button" class="modal-btn modal-btn-cancel" id="modalCancelBtn">${cancelText}</button>`
            : '';
        const confirmBtnClass = cancelText ? 'modal-btn modal-btn-primary' : 'modal-btn modal-btn-ok';

        overlay.innerHTML = `
            <div class="custom-modal-box">
                <div class="custom-modal-header${headerClass}">${title}</div>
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
   トップページ (index.html)
   ========================================================================== */
function initIndexPage() {
    const linkActions = {
        Superfan_Terms: () => window.open('https://www.tiktok.com/live/monetization/fan-club/anchor/sub-announcement-ls?lang=ja-JP', '_blank'),
        Login:          () => { window.location.href = 'login.html'; },
        HomePage:       () => { window.location.href = 'https://sites.google.com/view/gobou-tiktok/%E3%83%9B%E3%83%BC%E3%83%A0'; },
        GifterLevel:    () => showCustomModal({
            title: 'お知らせ',
            type: 'default',
            bodyHtml: '<p style="margin:0;">準備中です！</p>',
            confirmText: '閉じる'
        }),
        HeartMeLevel:   () => showCustomModal({
            title: 'お知らせ',
            type: 'default',
            bodyHtml: '<p style="margin:0;">準備中です！</p>',
            confirmText: '閉じる'
        }),
        Terms:          () => { window.location.href = 'terms.html'; }
    };

    Object.entries(linkActions).forEach(([id, handler]) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', handler);
    });
}

/* ==========================================================================
   ログインページ (login.html)
   ========================================================================== */
function initLoginPage() {
    const idInput = document.getElementById('TIkTokID');
    const passInput = document.getElementById('Password');
    const form = document.getElementById('LoginForm');
    const loginBtn = document.getElementById('LoginButton');
    const goTopBtn = document.getElementById('GoTopButton');
    const loading = document.getElementById('loading');

    const setFormDisabled = (disabled) => {
        if (loading) loading.style.display = disabled ? 'block' : 'none';
        [idInput, passInput, loginBtn, goTopBtn].forEach(el => { if (el) el.disabled = disabled; });
        document.querySelectorAll('.password-toggle').forEach(btn => { btn.disabled = disabled; });
    };

    // Systemシートから公開お知らせ＆メンテナンス状態を非同期取得
    loadPublicAnnouncement_();

    if (goTopBtn) {
        goTopBtn.addEventListener('click', () => {
            window.location.href = 'index.html';
        });
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const userID = idInput.value.trim();
        const rawPassWord = passInput.value.trim();

        if (!userID || !rawPassWord) {
            await showCustomModal({
                title: '入力確認',
                type: 'error',
                bodyHtml: '<p style="margin:0;">TikTok IDとパスワードを入力してください。</p>',
                confirmText: '閉じる'
            });
            (!userID ? idInput : passInput).focus();
            return;
        }

        setFormDisabled(true);

        try {
            // 送信前にフロント側でSHA-256ハッシュ化
            const hashedPassWord = await hashPasswordClient_(rawPassWord);

            const params = new URLSearchParams({
                userID,
                passWord: hashedPassWord,
                valueFlag: "1"
            });
            const response = await fetch(API_URL, {
                method: "POST",
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: params
            });

            if (!response.ok) {
                setFormDisabled(false);
                await showCustomModal({
                    title: '通信エラー',
                    type: 'error',
                    bodyHtml: '<p style="margin:0;">通信中にエラーが発生しました。しばらくしてから再度お試しください。</p>',
                    confirmText: '閉じる'
                });
                return;
            }

            const result = await response.json();
            setFormDisabled(false);

            switch (result.status) {
                case "MAINTENANCE":
                    await showCustomModal({
                        title: 'メンテナンスのお知らせ',
                        type: 'error',
                        bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || '現在メンテナンス中です。')}</p>`,
                        confirmText: 'OK'
                    });
                    window.location.href = 'maintenance.html';
                    break;
                case "AUTH_ERROR":
                case "LOGIN_FAILED":
                    await showCustomModal({
                        title: 'ログインエラー',
                        type: 'error',
                        bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || 'IDまたはパスワードが正しくありません。')}</p>`,
                        confirmText: '閉じる'
                    });
                    idInput.value = "";
                    passInput.value = "";
                    idInput.focus();
                    break;
                case "SUCCESS":
                    if (!result.data) {
                        await showCustomModal({
                            title: 'お知らせ',
                            type: 'error',
                            bodyHtml: '<p style="margin:0;">ログインは成功しましたが、ユーザーデータが取得できませんでした。</p>',
                            confirmText: '閉じる'
                        });
                        return;
                    }
                    saveSessionData(result.data);
                    window.location.href = result.data.first_password_flag ? 'first-password.html' : 'main.html';
                    break;
                default:
                    await showCustomModal({
                        title: 'お知らせ',
                        type: 'error',
                        bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || 'ログインに失敗しました。')}</p>`,
                        confirmText: '閉じる'
                    });
                    break;
            }
        } catch (error) {
            setFormDisabled(false);
            await showCustomModal({
                title: '通信エラー',
                type: 'error',
                bodyHtml: '<p style="margin:0;">通信中にエラーが発生しました。しばらくしてから再度お試しください。</p>',
                confirmText: '閉じる'
            });
        } finally {
            setFormDisabled(false);
        }
    });
}

/* ==========================================================================
   初回パスワード変更ページ (first-password.html)
   ========================================================================== */
async function initFirstPasswordPage() {
    const id = sessionStorage.getItem('id');
    const token = sessionStorage.getItem('token');

    if (!id || !token) {
        await clearSessionAndRedirect('ログインが確認できませんでした。再度ログインしてください。', {
            title: 'ログインが必要です',
            type: 'error',
            confirmText: 'ログイン画面へ'
        });
        return;
    }

    const form = document.getElementById('firstPasswordForm');
    const passInput = document.getElementById('passwordInput');
    const submitBtn = document.getElementById('submitButton');
    const loading = document.getElementById('loading');
    const ruleHint = document.getElementById('firstPassRuleHint');

    if (ruleHint && passInput) {
        passInput.addEventListener('input', () => {
            const len = passInput.value.trim().length;
            const isValid = len >= MIN_PASSWORD_LENGTH;
            ruleHint.classList.toggle('is-valid', isValid);
            ruleHint.textContent = isValid
                ? `✓ 条件を満たしています（${len}文字）`
                : `※パスワードは${MIN_PASSWORD_LENGTH}文字以上で設定してください（現在 ${len}文字）`;
        });
    }

    const setFormDisabled = (disabled) => {
        if (loading) loading.style.display = disabled ? 'block' : 'none';
        passInput.disabled = disabled;
        submitBtn.disabled = disabled;
        document.querySelectorAll('.password-toggle').forEach(btn => { btn.disabled = disabled; });
    };

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const rawNewPassword = passInput.value.trim();
        if (rawNewPassword.length < MIN_PASSWORD_LENGTH) {
            await showCustomModal({
                title: '入力確認',
                type: 'error',
                bodyHtml: `<p style="margin:0;">新しいパスワードは${MIN_PASSWORD_LENGTH}文字以上で設定してください。</p>`,
                confirmText: '閉じる'
            });
            passInput.focus();
            return;
        }

        setFormDisabled(true);

        try {
            // 送信前にフロント側でSHA-256ハッシュ化
            const hashedNewPassword = await hashPasswordClient_(rawNewPassword);

            const params = new URLSearchParams({
                id,
                passWord: hashedNewPassword,
                token,
                valueFlag: "9"
            });

            const response = await fetch(API_URL, {
                method: "POST",
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: params
            });

            if (!response.ok) {
                setFormDisabled(false);
                await clearSessionAndRedirect(`サーバー通信エラー(${response.status}): 再度ログインしてください。`, {
                    title: '通信エラー',
                    type: 'error',
                    confirmText: 'ログイン画面へ'
                });
                return;
            }

            const result = await response.json();
            setFormDisabled(false);

            switch (result.status) {
                case "TOKEN_ERROR":
                case "ID_ERROR":
                case "ID_NOT_FOUND":
                    await clearSessionAndRedirect(result.message || 'セッションの有効期限が切れました。再度ログインしてください。', {
                        title: '認証エラー',
                        type: 'error',
                        confirmText: 'ログイン画面へ'
                    });
                    break;
                case "SUCCESS":
                    await showCustomModal({
                        title: 'パスワード設定完了',
                        type: 'success',
                        bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || '新しいパスワードを設定しました。')}</p>`,
                        confirmText: 'OK'
                    });
                    window.location.href = 'main.html';
                    break;
                default:
                    await showCustomModal({
                        title: 'お知らせ',
                        type: 'error',
                        bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || 'パスワードの設定に失敗しました。')}</p>`,
                        confirmText: '閉じる'
                    });
                    break;
            }
        } catch (error) {
            setFormDisabled(false);
            await showCustomModal({
                title: '通信エラー',
                type: 'error',
                bodyHtml: '<p style="margin:0;">通信エラーが発生しました。ネットワーク接続を確認してください。</p>',
                confirmText: '閉じる'
            });
        } finally {
            setFormDisabled(false);
        }
    });
}

/**
 * ログイン画面の「お知らせ」とメンテナンス状態をGASから非同期取得して反映
 */
async function loadPublicAnnouncement_() {
    const textEl = document.getElementById('announcementText');
    if (!textEl) return;

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ valueFlag: "11" })
        });
        if (!response.ok) throw new Error('HTTP error');

        const result = await response.json();
        const info = (result && result.status === "SUCCESS" && result.data) ? result.data : {};
        const announcement = String(info.announcement || '').trim();
        const isMaintenance = Boolean(info.maintenance);

        textEl.classList.remove('is-loading', 'has-notice', 'is-maintenance');

        if (isMaintenance) {
            textEl.classList.add('is-maintenance');
            textEl.textContent = announcement
                ? `【メンテナンス中】\n${announcement}`
                : '現在メンテナンス中です。作業終了まで今しばらくお待ちください。';
        } else if (announcement) {
            textEl.classList.add('has-notice');
            textEl.textContent = announcement;
        } else {
            textEl.textContent = '現在お知らせはありません。';
        }
    } catch (_) {
        textEl.classList.remove('is-loading', 'has-notice', 'is-maintenance');
        textEl.textContent = '現在お知らせはありません。';
    }
}
