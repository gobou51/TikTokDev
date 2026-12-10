const API_URL = "https://script.google.com/macros/s/AKfycbw5YDWhpOCvtgwlRo-Ki1Xv6yrs4q1QkNSlDkVl1c5EQsFC5LRJ7zy3tcpGoN8L18ywwA/exec";

const SESSION_STORAGE_KEYS = [
    'name', 'id', 'tiktokid', 'coin', 'like', 'rank', 'bonus', 'exp', 'nextrank', 'points',
    'medal', 'benefitslist', 'token', 'pointusageistory', 'messagelist'
];

const ARRAY_STORAGE_KEYS = ['medal', 'benefitslist', 'pointusageistory', 'messagelist'];
const MIN_PASSWORD_LENGTH = 8;

document.addEventListener('DOMContentLoaded', () => {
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
        initFirstPasswordPage();
    }
});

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

function clearSessionAndRedirect(message) {
    SESSION_STORAGE_KEYS.forEach(key => sessionStorage.removeItem(key));
    if (message) alert(message);
    window.location.href = 'login.html';
}

/* ==========================================================================
   トップページ (index.html)
   ========================================================================== */
function initIndexPage() {
    const linkActions = {
        Superfan_Terms: () => window.open('https://www.tiktok.com/live/monetization/fan-club/anchor/sub-announcement-ls?lang=ja-JP', '_blank'),
        Login:          () => { window.location.href = 'login.html'; },
        HomePage:       () => { window.location.href = 'https://sites.google.com/view/gobou-tiktok/%E3%83%9B%E3%83%BC%E3%83%A0'; },
        GifterLevel:    () => alert('準備中です！'),
        HeartMeLevel:   () => alert('準備中です！'),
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
            alert('TikTokIDとパスワードを入力してください。');
            (!userID ? idInput : passInput).focus();
            return;
        }

        if (loading) loading.style.display = 'block';
        [idInput, passInput, loginBtn, goTopBtn].forEach(el => { if (el) el.disabled = true; });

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
                alert("通信中にエラーが発生しました。しばらくしてから再度お試しください。");
                return;
            }

            const result = await response.json();

            switch (result.status) {
                case "MAINTENANCE":
                    alert(result.message);
                    window.location.href = 'maintenance.html';
                    break;
                case "AUTH_ERROR":
                case "LOGIN_FAILED":
                    alert(result.message);
                    idInput.value = "";
                    passInput.value = "";
                    idInput.focus();
                    break;
                case "SUCCESS":
                    if (!result.data) {
                        alert("ログインは成功しましたが、ユーザーデータが取得できませんでした。");
                        return;
                    }
                    saveSessionData(result.data);
                    window.location.href = result.data.first_password_flag ? 'first-password.html' : 'main.html';
                    break;
                default:
                    alert(result.message);
                    break;
            }
        } catch (error) {
            alert("通信中にエラーが発生しました。しばらくしてから再度お試しください。");
        } finally {
            if (loading) loading.style.display = 'none';
            [idInput, passInput, loginBtn, goTopBtn].forEach(el => { if (el) el.disabled = false; });
        }
    });
}

/* ==========================================================================
   初回パスワード変更ページ (first-password.html)
   ========================================================================== */
function initFirstPasswordPage() {
    const id = sessionStorage.getItem('id');
    const token = sessionStorage.getItem('token');

    if (!id || !token) {
        clearSessionAndRedirect('ログインしてください。');
        return;
    }

    const form = document.getElementById('firstPasswordForm');
    const passInput = document.getElementById('passwordInput');
    const submitBtn = document.getElementById('submitButton');
    const loading = document.getElementById('loading');

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const rawNewPassword = passInput.value.trim();
        if (rawNewPassword.length < MIN_PASSWORD_LENGTH) {
            alert(`新しいパスワードは${MIN_PASSWORD_LENGTH}文字以上で設定してください。`);
            passInput.focus();
            return;
        }

        if (loading) loading.style.display = 'block';
        passInput.disabled = true;
        submitBtn.disabled = true;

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
                clearSessionAndRedirect(`サーバー通信エラー(${response.status}): 再度ログインしてください。`);
                return;
            }

            const result = await response.json();

            switch (result.status) {
                case "TOKEN_ERROR":
                case "ID_ERROR":
                case "ID_NOT_FOUND":
                    clearSessionAndRedirect(result.message);
                    break;
                case "SUCCESS":
                    alert(result.message);
                    window.location.href = 'main.html';
                    break;
                default:
                    alert(result.message);
                    break;
            }
        } catch (error) {
            alert('通信エラーが発生しました。ネットワーク接続を確認してください。');
        } finally {
            if (loading) loading.style.display = 'none';
            passInput.disabled = false;
            submitBtn.disabled = false;
        }
    });
}