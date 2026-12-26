// .env.local에서 불러온 환경 변수 사용 (코드 내 URL/API Key 하드코딩 없음)
const ENV = window.__ENV__ || {};
const SUPABASE_URL = ENV.SUPABASE_URL || "";
const SUPABASE_API_KEY = ENV.SUPABASE_API_KEY || "";

const supabaseClient =
  window.supabase && SUPABASE_URL && SUPABASE_API_KEY
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_API_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      })
    : null;

const form = document.getElementById("expense-form");
const dateInput = document.getElementById("expense-date");
const amountInput = document.getElementById("expense-amount");
const descInput = document.getElementById("expense-description");
const saveButton = document.getElementById("save-button");
const saveButtonLabel = saveButton.querySelector("span");
const errorEl = document.getElementById("form-error");

const expenseListEl = document.getElementById("expense-list");
const emptyStateEl = document.getElementById("empty-state");
const emptyTextEl = emptyStateEl.querySelector(".empty-text");
const ledgerTotalEl = document.getElementById("ledger-total");
const ledgerCountEl = document.getElementById("ledger-count");
const toastEl = document.getElementById("toast");
const toastMessageEl = document.getElementById("toast-message");

const dbStatusEl = document.getElementById("db-status");
const dbStatusTextEl = document.getElementById("db-status-text");

let expensesState = [];
let toastTimer = null;

function setDbStatus(state, text) {
  dbStatusEl.classList.remove("connected", "error");
  if (state === "connected") dbStatusEl.classList.add("connected");
  if (state === "error") dbStatusEl.classList.add("error");
  dbStatusTextEl.textContent = text;
}

function formatNumber(num) {
  return Number(num).toLocaleString("ko-KR");
}

function formatDateKorean(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  return `${year}. ${month}. ${day}.`;
}

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
}

function clearError() {
  errorEl.textContent = "";
  errorEl.hidden = true;
}

function showToast(message) {
  toastMessageEl.textContent = message;
  toastEl.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2200);
}

// 금액 입력 시 실시간 천 단위 콤마 포맷팅
amountInput.addEventListener("input", () => {
  clearError();
  const digitsOnly = amountInput.value.replace(/[^\d]/g, "");
  if (!digitsOnly) {
    amountInput.value = "";
    return;
  }
  const numericValue = parseInt(digitsOnly, 10);
  amountInput.value = formatNumber(numericValue);
});

dateInput.addEventListener("input", clearError);
descInput.addEventListener("input", clearError);

// 지출 내역을 카드 형태로 화면에 렌더링
function renderExpenses(expenses) {
  const total = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  ledgerTotalEl.textContent = `₩${formatNumber(total)}`;
  ledgerCountEl.textContent = `총 ${expenses.length}건`;

  if (expenses.length === 0) {
    emptyTextEl.textContent = "아직 저장된 지출 내역이 없습니다.";
    emptyStateEl.hidden = false;
    expenseListEl.hidden = true;
    expenseListEl.innerHTML = "";
    return;
  }

  emptyStateEl.hidden = true;
  expenseListEl.hidden = false;
  expenseListEl.innerHTML = "";

  expenses.forEach((item) => {
    const li = document.createElement("li");
    li.className = "expense-item";

    const infoDiv = document.createElement("div");
    infoDiv.className = "expense-info";

    const descSpan = document.createElement("span");
    descSpan.className = "expense-desc";
    descSpan.textContent = item.description;

    const dateSpan = document.createElement("span");
    dateSpan.className = "expense-date";
    dateSpan.textContent = formatDateKorean(item.date);

    infoDiv.appendChild(descSpan);
    infoDiv.appendChild(dateSpan);

    const rightDiv = document.createElement("div");
    rightDiv.className = "expense-right";

    const amountSpan = document.createElement("span");
    amountSpan.className = "expense-amount";
    amountSpan.textContent = `₩${formatNumber(item.amount)}`;

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete-btn";
    deleteBtn.setAttribute("aria-label", `${item.description} 내역 삭제`);
    deleteBtn.title = "삭제";
    deleteBtn.textContent = "×";
    deleteBtn.addEventListener("click", () => {
      deleteExpense(item.id, deleteBtn);
    });

    rightDiv.appendChild(amountSpan);
    rightDiv.appendChild(deleteBtn);

    li.appendChild(infoDiv);
    li.appendChild(rightDiv);
    expenseListEl.appendChild(li);
  });
}

// 페이지 로드 시 Supabase에서 기존 데이터를 최신순(created_at 내림차순)으로 불러오기
async function fetchExpenses() {
  if (!SUPABASE_URL || !SUPABASE_API_KEY) {
    setDbStatus("error", "환경 변수 없음");
    emptyTextEl.textContent = ".env.local 설정을 확인해 주세요.";
    showError(".env.local에서 SUPABASE_URL 또는 SUPABASE_API_KEY를 찾지 못했습니다.");
    return;
  }

  if (!supabaseClient) {
    setDbStatus("error", "SDK 로드 실패");
    emptyTextEl.textContent = "Supabase 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.";
    return;
  }

  emptyTextEl.textContent = "지출 내역을 불러오는 중...";

  const { data, error } = await supabaseClient
    .from("expenses")
    .select("id, created_at, date, amount, description")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Supabase 조회 오류:", error);
    setDbStatus("error", "연결 오류");
    emptyTextEl.textContent = "데이터를 불러오지 못했습니다.";
    showError(`데이터 조회 실패: ${error.message}`);
    return;
  }

  setDbStatus("connected", "Supabase 연결됨");
  expensesState = data || [];
  renderExpenses(expensesState);
}

async function deleteExpense(id, buttonEl) {
  if (!supabaseClient) return;
  if (buttonEl) buttonEl.disabled = true;

  const { error } = await supabaseClient
    .from("expenses")
    .delete()
    .eq("id", id);

  if (error) {
    console.error("Supabase 삭제 오류:", error);
    if (buttonEl) buttonEl.disabled = false;
    showError(`삭제 중 오류가 발생했습니다: ${error.message}`);
    return;
  }

  expensesState = expensesState.filter((item) => item.id !== id);
  renderExpenses(expensesState);
  showToast("지출 내역이 삭제되었습니다.");
}

// 저장 버튼 클릭 시 expenses 테이블에 추가하고 입력창 비우기
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError();

  if (!supabaseClient) {
    showError("Supabase 연결 정보를 확인할 수 없습니다.");
    return;
  }

  const date = dateInput.value.trim();
  const rawAmount = amountInput.value.replace(/[^\d]/g, "");
  const amount = rawAmount ? parseInt(rawAmount, 10) : 0;
  const description = descInput.value.trim();

  if (!date) {
    showError("날짜를 선택해 주세요.");
    dateInput.focus();
    return;
  }

  if (!amount || amount <= 0) {
    showError("금액을 올바르게 입력해 주세요.");
    amountInput.focus();
    return;
  }

  if (amount > 2147483647) {
    showError("금액이 너무 큽니다 (최대 약 21억 원).");
    amountInput.focus();
    return;
  }

  if (!description) {
    showError("지출 내용을 입력해 주세요.");
    descInput.focus();
    return;
  }

  saveButton.disabled = true;
  saveButtonLabel.textContent = "저장 중...";

  try {
    const { data, error } = await supabaseClient
      .from("expenses")
      .insert([{ date, amount, description }])
      .select("id, created_at, date, amount, description")
      .single();

    if (error) {
      console.error("Supabase 저장 오류:", error);
      showError(`저장 실패: ${error.message}`);
      return;
    }

    // 최신 데이터가 맨 위에 오도록 맨 앞에 추가
    expensesState = [data, ...expensesState];
    renderExpenses(expensesState);

    // 저장 후 모든 입력창(날짜, 금액, 내용) 비우기
    form.reset();
    dateInput.value = "";
    amountInput.value = "";
    descInput.value = "";

    setDbStatus("connected", "Supabase 연결됨");
    showToast("지출 내역이 저장되었습니다.");
  } finally {
    saveButton.disabled = false;
    saveButtonLabel.textContent = "저장하기";
  }
});

// 페이지 로드 시 기존 데이터 불러오기
fetchExpenses();
