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

document.addEventListener('DOMContentLoaded', () => {
    const userData = getUserDataFromSession();

    // 未ログイン時はログイン画面へ強制リダイレクト
    if (!userData.id || !userData.token) {
        redirectToLogin('ログインしてください。');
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

function redirectToLogin(alertMessage) {
    SESSION_STORAGE_KEYS.forEach(key => sessionStorage.removeItem(key));
    if (alertMessage) alert(alertMessage);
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
            redirectToLogin(`サーバー通信エラー(${response.status}): 再度ログインしてください。`);
            return null;
        }

        const result = await response.json();

        if (result.status === "MAINTENANCE") {
            alert(result.message);
            window.location.href = 'maintenance.html';
            return null;
        }
        if (["TOKEN_ERROR", "ID_ERROR", "ID_NOT_FOUND"].includes(result.status)) {
            redirectToLogin(result.message);
            return null;
        }
        return result;

    } catch (error) {
        alert("通信中にエラーが発生しました。しばらくしてから再度お試しください。");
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
                alert(result.message || "ユーザーデータが取得できませんでした。");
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
            alert('内容を入力してください。');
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
        alert(result.message);
        if (result.status === "SUCCESS") {
            messageInput.value = "";
        }
    });
}

/* ==========================================================================
2. 名前変更 (change-name.html)
   ========================================================================== */
function initChangeNamePage() {
    const form = document.getElementById('changeNameForm');
    const nameInput = document.getElementById('newNameInput');
    const submitBtn = document.getElementById('SubmitButton');

    const handleNameChange = async () => {
        const newName = nameInput.value.trim();
        if (!newName) {
            alert('新しい名前を入力してください。');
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
        alert(result.message);
        if (result.status === "SUCCESS") {
            sessionStorage.setItem('name', result.name);
            window.location.reload();
        }
    };

    form.addEventListener('submit', (e) => { e.preventDefault(); handleNameChange(); });
    submitBtn.addEventListener('click', handleNameChange);
}

/* ==========================================================================
3. パスワード変更 (change-password.html)
   ========================================================================== */
function initChangePasswordPage() {
    const newPassInput = document.getElementById('newPassInput');
    const confirmInput = document.getElementById('confirmNewPass');
    const submitBtn = document.getElementById('SubmitButton');

    submitBtn.addEventListener('click', async () => {
        const newPass = newPassInput.value;
        const confirmPass = confirmInput.value;

        if (newPass.length < MIN_PASSWORD_LENGTH) {
            alert(`新しいパスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください。`);
            newPassInput.focus();
            return;
        }
        if (newPass !== confirmPass) {
            alert('新しいパスワードと確認用のパスワードが一致しません。');
            confirmInput.value = "";
            confirmInput.focus();
            return;
        }

        const userData = getUserDataFromSession();
        // 送信前にフロント側でSHA-256ハッシュ化
        const hashedNewPass = await hashPasswordClient_(newPass);

        const result = await postToGas({
            id: userData.id,
            passWord: hashedNewPass,
            token: userData.token,
            valueFlag: VALUE_FLAG.CHANGE_PASS
        });

        if (!result) return;
        if (result.status === "SUCCESS") {
            redirectToLogin(result.message);
        } else {
            alert(result.message);
        }
    });
}

/* ==========================================================================
   独自モーダルヘルパー（確認・結果通知）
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
4. ポイント利用 (use-point.html)
   ========================================================================== */
function initUsePointPage() {
    const selectEl = document.getElementById('usePointList');
    const descEl = document.getElementById('whatIsThis');
    const noticeEl = document.getElementById('notice');
    const submitBtn = document.getElementById('SubmitButton');

    const rawBenefits = getArrayFromSession('benefitslist');
    const benefitItems = Array.isArray(rawBenefits[0])
        ? rawBenefits
        : Array.from({ length: Math.floor(rawBenefits.length / 5) }, (_, i) => rawBenefits.slice(i * 5, i * 5 + 5));

    while (selectEl.options.length > 1) {
        selectEl.remove(1);
    }

    if (benefitItems.length > 0) {
        benefitItems.forEach(item => {
            if (item[0] && item[1] && item[2] !== undefined && !isNaN(Number(item[2]))) {
                const option = document.createElement('option');
                option.value = `${item[0]},${item[2]}`;
                option.textContent = item[1];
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
        descEl.textContent = "";
        noticeEl.textContent = "";

        const selectedId = event.target.value.split(',')[0];
        const found = benefitItems.find(item => String(item[0]) === String(selectedId));
        if (found) {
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
        const itemTitle = selectEl.options[selectEl.selectedIndex].text;

        const userData = getUserDataFromSession();
        const currentPoints = Number(String(userData.points ?? '0').replace(/,/g, ''));
        const afterPoints = !isNaN(currentPoints) ? currentPoints - cost : null;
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
            // 最新の有効特典リストが返ってきた場合は sessionStorage を上書き（無効化された特典をプルダウンから除外）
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

        // OKボタン押下後に画面全体（ヘッダーのポイント残高・プルダウン等）を最新化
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
    const refreshHistoryBtn = document.getElementById('refreshPointHistoryButton');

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

    if (refreshHistoryBtn) {
        refreshHistoryBtn.addEventListener('click', async () => {
            const userData = getUserDataFromSession();
            const result = await postToGas({
                id: userData.id,
                token: userData.token,
                valueFlag: VALUE_FLAG.USED_POINT_LIST
            });
            if (!result) return;

            if (result.status === "SUCCESS") {
                if (Array.isArray(result.pointusageistory)) {
                    sessionStorage.setItem('pointusageistory', JSON.stringify(result.pointusageistory));
                }
                alert(result.message);
                window.location.reload();
            } else {
                alert(result.message);
            }
        });
    }
}

/* ==========================================================================
6. メッセージ一覧 (message.html)
   ========================================================================== */
function initMessagePage() {
    const table = document.getElementById('messagelist');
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
        return;
    }

    const userData = getUserDataFromSession();

    messages.forEach(([msgId, date, category, title, content]) => {
        const mainRow = table.insertRow(-1);
        mainRow.classList.add('message-header-row');

        mainRow.insertCell(0).textContent = date || '';
        mainRow.insertCell(1).textContent = category || '';
        mainRow.insertCell(2).textContent = title || '';

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.textContent = '削除';
        deleteBtn.classList.add('btn-delete-message');
        deleteBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (!confirm("このメッセージを削除してもよろしいですか？")) return;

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
                }
                alert(result.message);
                window.location.reload();
            } else {
                alert(result.message);
            }
        });
        mainRow.insertCell(3).appendChild(deleteBtn);

        // 詳細行（XSS対策のため textContent で安全にテキスト挿入）
        const contentRow = table.insertRow(-1);
        contentRow.classList.add('message-content-row');
        contentRow.style.display = 'none';
        const contentCell = contentRow.insertCell(0);
        contentCell.colSpan = 4;
        contentCell.textContent = String(content || '');

        let isReadSent = false;
        mainRow.addEventListener('click', () => {
            const isHidden = contentRow.style.display === 'none';
            contentRow.style.display = isHidden ? 'table-row' : 'none';
            mainRow.classList.toggle('active', isHidden);

            if (isHidden && !isReadSent) {
                isReadSent = true;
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
        });
    });
}