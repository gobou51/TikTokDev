const API_URL = "https://script.google.com/macros/s/AKfycbw5YDWhpOCvtgwlRo-Ki1Xv6yrs4q1QkNSlDkVl1c5EQsFC5LRJ7zy3tcpGoN8L18ywwA/exec";

const VALUE_FLAG = {
    CONTACT: "2",
    CHANGE_PASS: "3",
    CHANGE_NAME: "4",
    USE_POINT: "5",
    USED_POINT_LIST: "6",
    DELETE_MESSAGE: "7",
    READ_MESSAGE: "8",
    RELOAD: "10"
};

const SESSION_STORAGE_KEYS = [
    'name', 'id', 'tiktokid', 'coin', 'like', 'rank', 'bonus', 'exp', 'nextrank', 'points',
    'medal', 'benefitslist', 'token', 'pointusageistory', 'messagelist'
];

const ARRAY_STORAGE_KEYS = ['medal', 'benefitslist', 'pointusageistory', 'messagelist'];
const MIN_PASSWORD_LENGTH = 8;

// ナビゲーション定義（追加・変更はここだけで全画面に反映）
const NAV_ITEMS = [
    { id: 'goToContactPageButton',    label: 'お問い合わせ',     href: 'contact.html' },
    { id: 'goToChangeNamePageButton', label: '名前変更',         href: 'change-name.html' },
    { id: 'goToChangePassPageButton', label: 'パスワード変更',   href: 'change-password.html' },
    { id: 'goToMessagesPageButton',   label: 'メッセージ',       href: 'message.html' },
    { id: 'goToUsePointPageButton',   label: 'ポイント利用',     href: 'use-point.html' },
    { id: 'goToUsedPointsPageButton', label: 'ポイント利用履歴', href: 'used-points.html' }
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

    // 各ページ固有機能の自動初期化
    if (document.getElementById('contactForm')) initContactPage();
    if (document.getElementById('changeNameForm')) initChangeNamePage();
    if (document.getElementById('changePasswordForm')) initChangePasswordPage();
    if (document.getElementById('usePointForm')) initUsePointPage();
    if (document.getElementById('pointuselist')) initUsedPointsPage();
    if (document.getElementById('messagelist')) initMessagePage();
});

/* ==========================================================================
   共通ユーティリティ・API通信
   ========================================================================== */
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

/**
 * sessionStorage から配列データを安全に取得（JSON形式・旧カンマ区切り両対応）
 */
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

function setLoading(isLoading) {
    const loading = document.getElementById('loading');
    if (loading) loading.style.display = isLoading ? 'block' : 'none';

    // ローディング中はメッセージ一覧のクリック・ホバー反応も一括無効化
    const messageTable = document.getElementById('messagelist');
    if (messageTable) {
        messageTable.style.pointerEvents = isLoading ? 'none' : '';
    }

    const currentFile = window.location.pathname.split('/').pop() || 'main.html';
    document.querySelectorAll('button, input, select, textarea').forEach(el => {
        const navItem = NAV_ITEMS.find(item => item.id === el.id);
        if (navItem && navItem.href === currentFile) {
            el.disabled = true; // 現在ページのナビボタンは常に無効
        } else {
            el.disabled = isLoading;
        }
    });
}

/**
 * 独自モーダルを表示してからセッションを破棄し、ログイン画面へ遷移する
 */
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

/**
 * GAS API 共通POSTヘルパー
 */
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

/* ==========================================================================
   共通レイアウト生成＆ステータス描画
   ========================================================================== */
function renderCommonLayout() {
    const headerContainer = document.getElementById('commonHeader');
    const currentFile = window.location.pathname.split('/').pop() || 'main.html';

    if (headerContainer) {
        const navHtml = NAV_ITEMS.map(item => {
            const isCurrent = currentFile === item.href;
            return `<li><button type="button" class="action-button${isCurrent ? ' active' : ''}" id="${item.id}"${isCurrent ? ' disabled aria-current="page"' : ''}>${item.label}</button></li>`;
        }).join('');

        headerContainer.innerHTML = `
            <section id="userStatusArea" aria-labelledby="userStatusHeading">
                <h2 id="userStatusHeading" class="section-title visually-hidden">ユーザーステータス</h2>
                <div class="button-container">
                    <button type="button" id="refreshButton" class="btn-secondary">
                        <span class="icon-refresh"></span> 更新
                    </button>
                    <button type="button" id="LogoutButton">
                        <span class="icon-power"></span>ログアウト
                    </button>
                </div>
                <div class="user-identification">
                    <p class="status-item">名前：<span id="UserName"></span></p>
                    <p class="status-item">TIkTokID：<span id="TIkTokID"></span></p>
                </div>
                <div class="status-grid">
                    <p class="status-item">ランク：<span id="Rank"></span></p>
                    <p class="status-item">総EXP：<span id="ExperiencePoints"></span></p>
                    <p class="status-item">次のランクまで：<span id="NextRank"></span></p>
                </div>
                <div class="status-grid">
                    <p class="status-item">総コイン数：<span id="Coin"></span></p>
                    <p class="status-item">総いいね数：<span id="Like"></span></p>
                    <p class="status-item">ボーナスEXP：<span id="Bonus"></span></p>
                </div>
                <div class="status-grid">
                    <p class="status-item">残りポイント：<span id="Point"></span></p>
                </div>
                <div id="MedalCollection" class="medal-area">
                    <h3 class="subsection-title">獲得メダル</h3>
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
        loadingDiv.innerHTML = `<div class="spinner"></div><p>処理中...</p>`;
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
        if (el.parentElement && el.parentElement.classList.contains('status-item')) {
            el.parentElement.style.display = val ? 'block' : 'none';
        }
        el.textContent = val || '';
    };

    setText('UserName', userData.name);
    setText('TIkTokID', userData.tiktokid);
    setStatusItem('Coin', userData.coin);
    setStatusItem('Like', userData.like);
    setStatusItem('Rank', userData.rank);
    setStatusItem('Bonus', userData.bonus);
    setStatusItem('Point', userData.points);
    setStatusItem('ExperiencePoints', userData.exp);
    setStatusItem('NextRank', userData.nextrank);

    const rankEl = document.getElementById('Rank');
    if (rankEl && userData.rank === '★') {
        rankEl.style.color = '#ffd700';
    }

    // メダル描画
    const medalContainer = document.getElementById('MedalCollection');
    if (medalContainer) {
        medalContainer.querySelectorAll('.dynamic-medal').forEach(el => el.remove());
        const medalUrls = getArrayFromSession('medal');

        if (medalUrls.length > 0) {
            medalUrls.forEach(url => {
                const img = document.createElement('img');
                img.src = url;
                img.width = 40;
                img.height = 40;
                img.alt = '獲得メダル';
                img.classList.add('dynamic-medal');
                medalContainer.appendChild(img);
            });
            medalContainer.style.display = 'block';
        } else {
            medalContainer.style.display = 'none';
        }
    }
}

function setupCommonEventListeners() {
    const refreshBtn = document.getElementById('refreshButton');
    const logoutBtn = document.getElementById('LogoutButton');

    if (refreshBtn) {
        refreshBtn.addEventListener('click', async () => {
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
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => redirectToLogin(''));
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
1. お問い合わせ (contact.html)
   ========================================================================== */
function initContactPage() {
    const messageInput = document.getElementById('messageInput');
    const submitBtn = document.getElementById('SubmitButton');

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
2. 名前変更 (change-name.html)
   ========================================================================== */
function initChangeNamePage() {
    const form = document.getElementById('changeNameForm');
    const nameInput = document.getElementById('newNameInput');
    if (!form || !nameInput) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const newName = nameInput.value.trim();
        if (!newName) {
            await showCustomModal({
                title: '入力確認',
                type: 'error',
                bodyHtml: '<p style="margin:0;">新しい名前を入力してください。</p>',
                confirmText: '閉じる'
            });
            nameInput.focus();
            return;
        }

        const userData = getUserDataFromSession();
        const result = await postToGas({
            id: userData.id,
            name: newName,
            token: userData.token,
            valueFlag: VALUE_FLAG.CHANGE_NAME
        });

        if (!result) return;
        const isSuccess = result.status === "SUCCESS";
        if (isSuccess) {
            sessionStorage.setItem('name', result.name);
        }
        await showCustomModal({
            title: isSuccess ? '名前変更完了' : 'お知らせ',
            type: isSuccess ? 'success' : 'error',
            bodyHtml: `<p style="margin:0; white-space:pre-line;">${escapeHtml_(result.message || (isSuccess ? '名前を変更しました。' : '名前の変更に失敗しました。'))}</p>`,
            confirmText: 'OK'
        });
        if (isSuccess) {
            window.location.reload();
        }
    });
}

/* ==========================================================================
3. パスワード変更 (change-password.html)
   ========================================================================== */
function initChangePasswordPage() {
    const form = document.getElementById('changePasswordForm');
    const newPassInput = document.getElementById('newPassInput');
    const confirmInput = document.getElementById('confirmNewPass');
    if (!form || !newPassInput || !confirmInput) return;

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
4. ポイント利用 (use-point.html)
   ========================================================================== */
function initUsePointPage() {
    const selectEl = document.getElementById('usePointList');
    const descEl = document.getElementById('whatIsThis');
    const noticeEl = document.getElementById('notice');
    const submitBtn = document.getElementById('SubmitButton');

    // 残枠表示用の要素を詳細エリアの先頭に自動生成（HTML変更不要）
    const detailsArea = document.getElementById('itemDetailsArea');
    let remainingEl = document.getElementById('remainingSlots');
    if (!remainingEl && detailsArea) {
        remainingEl = document.createElement('div');
        remainingEl.id = 'remainingSlots';
        remainingEl.className = 'item-remaining';
        remainingEl.style.display = 'none';
        remainingEl.style.fontWeight = 'bold';
        remainingEl.style.color = '#d9534f';
        remainingEl.style.marginBottom = '8px';
        detailsArea.insertBefore(remainingEl, detailsArea.firstChild);
    }

    const rawBenefits = getArrayFromSession('benefitslist');
    // 6要素配列（残枠付き）・旧5要素配列のどちらでも正しく扱えるように正規化
    const benefitItems = Array.isArray(rawBenefits[0])
        ? rawBenefits
        : Array.from({ length: Math.floor(rawBenefits.length / 6) }, (_, i) => rawBenefits.slice(i * 6, i * 6 + 6));

    while (selectEl.options.length > 1) {
        selectEl.remove(1);
    }

    if (benefitItems.length > 0) {
        benefitItems.forEach(item => {
            if (item[0] && item[1] && item[2] !== undefined && !isNaN(Number(item[2]))) {
                const option = document.createElement('option');
                const remaining = item[5] !== undefined ? String(item[5]).trim() : '';
                option.value = `${item[0]},${item[2]}`;
                option.textContent = remaining !== ''
                    ? `${item[1]}（残り ${remaining} 枠）`
                    : item[1];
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
    }

    selectEl.addEventListener('change', (event) => {
        if (remainingEl) {
            remainingEl.textContent = "";
            remainingEl.style.display = 'none';
        }
        descEl.textContent = "";
        noticeEl.textContent = "";

        const selectedId = event.target.value.split(',')[0];
        const found = benefitItems.find(item => String(item[0]) === String(selectedId));
        if (found) {
            const remaining = found[5] !== undefined ? String(found[5]).trim() : '';
            if (remainingEl && remaining !== '') {
                remainingEl.textContent = `※先着特典：残りあと ${remaining} 枠`;
                remainingEl.style.display = 'block';
            }
            descEl.textContent = found[3] ? String(found[3]) : "詳細情報が不足しています。";
            noticeEl.textContent = found[4] ? String(found[4]) : "";
        }
    });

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
        const currentPoints = Number(String(userData.points ?? '0').replace(/,/g, ''));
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
5. ポイント利用履歴 (used-points.html)
   ========================================================================== */
function initUsedPointsPage() {
    const table = document.getElementById('pointuselist');
    if (!table) return;

    const flatHistory = getArrayFromSession('pointusageistory');
    const rows = [];
    for (let i = 0; i < flatHistory.length; i += 3) {
        if (flatHistory.slice(i, i + 3).length === 3) {
            rows.push(flatHistory.slice(i, i + 3));
        }
    }

    while (table.rows.length > 1) {
        table.deleteRow(1);
    }

    if (rows.length > 0) {
        rows.forEach(([date, name, status]) => {
            const tr = table.insertRow(-1);
            tr.insertCell(0).textContent = date || '';
            tr.insertCell(1).textContent = name || '';
            const statusCell = tr.insertCell(2);
            statusCell.textContent = status || '';
            if (status) statusCell.classList.add(`status-${status.trim()}`);
        });
    } else {
        const cell = table.insertRow(-1).insertCell(0);
        cell.colSpan = 3;
        cell.textContent = "ポイント利用履歴はありません。";
        cell.style.padding = "12px";
    }
}

/* ==========================================================================
6. メッセージ一覧 (message.html)
   ========================================================================== */
function initMessagePage() {
    const table = document.getElementById('messagelist');
    if (!table) return;

    const userData = getUserDataFromSession();
    const sentReadIds = new Set();
    let isDeleting = false;

    // ローディング表示中・削除中・モーダル表示中か判定
    const isAppBusy = () => {
        if (isDeleting) return true;

        const loading = document.getElementById('loading');
        if (loading && window.getComputedStyle(loading).display !== 'none') {
            return true;
        }

        return Boolean(document.getElementById('customAppModal'));
    };

    // 一覧テーブル描画
    const renderMessageTable = () => {
        const flatMessages = getArrayFromSession('messagelist');
        const messages = [];

        for (let i = 0; i < flatMessages.length; i += 5) {
            if (flatMessages.slice(i, i + 5).length === 5) {
                messages.push(flatMessages.slice(i, i + 5));
            }
        }

        while (table.rows.length > 1) {
            table.deleteRow(1);
        }

        if (messages.length === 0) {
            const cell = table.insertRow(-1).insertCell(0);
            cell.colSpan = 4;
            cell.textContent = "現在、新しいメッセージはありません。";
            cell.style.padding = "12px";
            cell.style.textAlign = "center";
            return;
        }

        messages.forEach(([msgId, date, category, title, content]) => {
            const mainRow = table.insertRow(-1);
            mainRow.classList.add('message-header-row');

            mainRow.insertCell(0).textContent = date || '';
            mainRow.insertCell(1).textContent = category || '';
            mainRow.insertCell(2).textContent = title || '';

            // 削除ボタン（スタイル・ホバー色は main.css の .btn-delete-message に統一）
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
                                <span class="modal-summary-value">${escapeHtml_(String(date || ''))}</span>
                            </div>
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">カテゴリ</span>
                                <span class="modal-summary-value">${escapeHtml_(String(category || ''))}</span>
                            </div>
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">タイトル</span>
                                <span class="modal-summary-value highlight">${escapeHtml_(String(title || '（無題）'))}</span>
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
                        rowNumber: msgId,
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
            mainRow.insertCell(3).appendChild(deleteBtn);

            // 行全体クリックで本文モーダル表示＆ローディングなしでバックグラウンド既読送信
            mainRow.addEventListener('click', () => {
                if (isAppBusy()) return;

                if (!sentReadIds.has(String(msgId))) {
                    sentReadIds.add(String(msgId));
                    fetch(API_URL, {
                        method: "POST",
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({
                            userName: userData.name,
                            id: userData.id,
                            rowNumber: msgId,
                            token: userData.token,
                            valueFlag: VALUE_FLAG.READ_MESSAGE
                        })
                    }).catch(() => {});
                }

                showCustomModal({
                    title: title || 'メッセージ詳細',
                    bodyHtml: `
                        <div class="modal-summary-card">
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">日付</span>
                                <span class="modal-summary-value">${escapeHtml_(String(date || ''))}</span>
                            </div>
                            <div class="modal-summary-row">
                                <span class="modal-summary-label">カテゴリ</span>
                                <span class="modal-summary-value">${escapeHtml_(String(category || ''))}</span>
                            </div>
                        </div>
                        <div class="modal-message-body">${escapeHtml_(String(content || ''))}</div>
                    `,
                    confirmText: '閉じる',
                    wide: true
                });
            });
        });
    };

    renderMessageTable();
}