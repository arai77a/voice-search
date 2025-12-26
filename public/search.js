

document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('searchInput');
  const suggestions = document.getElementById('suggestions');
  const voiceBtn = document.getElementById('voiceBtn');
  const cameraBtn = document.getElementById("cameraBtn");
  const resultCount = document.getElementById('resultCount');
  const searchInput = document.getElementById("searchInput");
  const fileInput = document.createElement("input");
  const resultContainer = document.getElementById("resultContainer");
  const select = document.getElementById("labelSelect");
  const predImage = document.getElementById("predImage");
  
  const selectedDrugs = new Map();
  const footer = document.getElementById('selectedFooter');
  const countEl = document.getElementById('selectedCount');
  const modal = document.getElementById('modal');
  const selectedList = document.getElementById('selectedList');
  const sendBtn = document.getElementById('sendBtn');
  const closeModalBtn = document.getElementById('closeModal');

  const newDrugNameInput = document.getElementById('newDrugName'); // モーダル内の薬剤名 input

  
  // 薬剤の候補表示＆イベント設定　// 検索候補更新
  async function updateSuggestions() {
      // タグまたは入力欄から検索語を作成
      let query = normalizeDrugName(input.value.trim());
      if (!query) {
        suggestions.innerHTML = '<li>薬剤名を入力すると候補が表示されます</li>';
        resultCount.textContent = '';
        return;
      }

    try {
      const res = await fetch(`/yk/search?q=${encodeURIComponent(input.value)}`);
      const data = await res.json();

      resultCount.textContent = `該当件数: ${data.length} 件`;

      suggestions.innerHTML = data.length
        ? data.map((d, index) => `
          <li>
            <strong>${d.name}</strong><br>
            <small>${d.description || ''}</small><br>

            <div class="tabs">
              <div class="tab-buttons">
                <button class="tab-button active" data-target="basic-${index}">基本情報</button>
                <button class="tab-button" data-target="effects-${index}">副作用</button>
                <button class="tab-button" data-target="prep-${index}">配合・保存</button>
              </div>

              <div class="tab-content active" id="basic-${index}">
                <p><strong>用法・用量：</strong>${d.usage || '―'}</p>
                <p><strong>投与経路：</strong>${d.route || '―'}</p>
              </div>
              <div class="tab-content" id="effects-${index}">
                <p><strong>副作用：</strong>${d.sideEffects || '―'}</p>
                <p><strong>観察項目：</strong>${d.monitoring || '―'}</p>
              </div>
              <div class="tab-content" id="prep-${index}">
                <p><strong>混注可否：</strong>${d.mixture || '―'}</p>
                <p><strong>保存条件：</strong>${d.storage || '―'}</p>
              </div>
            </div>

            <br>

            <div style="text-align: right;">
              <button class="select-button" data-name="${d.name}">${selectedDrugs.has(d.name) ? '解除' : '選択'}</button>
              <button class="edit-btn" data-drug-name="${d.name}">編集</button>
              <button onclick="window.open('https://www.google.com/search?q=${encodeURIComponent(d.name + ' 添付文書')}', '_blank')">
                Googleで検索
              </button>
            </div>
          </li>
        `).join('')
        : `<li>該当する薬剤はありません<br>
        <br>
          <button id="addDrugBtn">薬剤を追加する</button>
        </li>`;
        
        // 薬剤追加モーダル
        const addDrugBtn = document.getElementById('addDrugBtn');
        if (addDrugBtn) {
          addDrugBtn.addEventListener('click', () => {
            newDrugNameInput.value = input.value; // 検索ボックスの値を薬剤名欄にコピー
            document.getElementById('addDrugModal').classList.remove('hidden');
          });
        }

      // タブ切り替え処理
      document.querySelectorAll('.tab-button').forEach(btn => {
        btn.addEventListener('click', () => {
          const targetId = btn.dataset.target;
          const container = btn.closest('.tabs');

          container.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
          container.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

          btn.classList.add('active');
          container.querySelector(`#${targetId}`).classList.add('active');
        });
      });

      // 選択ボタンのイベント設定
      document.querySelectorAll('.select-button').forEach(btn => {
        btn.addEventListener('click', () => {
          const rawName = btn.dataset.name;
          const name = normalizeDrugName(rawName);
      
          if (selectedDrugs.has(name)) {
            selectedDrugs.delete(name);
            btn.textContent = '選択';
          } else {
            selectedDrugs.set(name, true);
            btn.textContent = '解除';
          }
          countEl.textContent = selectedDrugs.size;
        });
      });
    } catch (e) {
      console.error('検索エラー:', e);
      suggestions.innerHTML = '<li>検索に失敗しました</li>';
      resultCount.textContent = '';
    }

  }

  //検索候補更新
  input.addEventListener('input', updateSuggestions);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const query = input.value.trim();
      if (query) {
        saveSearchHistory(query);
        updateSuggestions();
      }
    }
  });

  //音声ボタン
  voiceBtn.addEventListener('click', () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('音声認識はこのブラウザでサポートされていません。');
      return;
    }
    
    const recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.start();

    recognition.onresult = event => {
      const text = event.results[0][0].transcript.trim();
      const terms =text.split(/\s+/); // 複数単語対応
      // すでにある入力があればスペースでつなぐ
      if (input.value.trim()) {
        input.value = `${input.value.trim()} ${text}`;
      } else {
        input.value = text;
      }

      saveSearchHistory(text); // ←ここで履歴に追加
      updateSuggestions();
    };

    recognition.onerror = event => {
      alert('音声認識エラー: ' + event.error);
    };
  });

  // カメラボタン
fileInput.type = "file";
fileInput.accept = "image/*";
//fileInput.capture = "environment"; // スマホカメラ起動

cameraBtn.addEventListener("click", () => {
  fileInput.click();
});

// 画像選択後の処理
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  if (!file) return;

  // プレビュー用モーダル要素
  const modal = document.getElementById("imagePreviewModal");
  const img = document.getElementById("imagePreviewImg");
  const btnConfirm = document.getElementById("imagePreviewConfirm");
  const btnCancel = document.getElementById("imagePreviewCancel");
  const btnClose = document.getElementById("imagePreviewClose");

  // プレビュー表示
  const reader = new FileReader();
  reader.onload = () => {
    img.src = reader.result;
    modal.classList.remove("hidden");
  };
  reader.readAsDataURL(file);

  // モーダル閉じる関数
  const closeModal = () => {
    modal.classList.add("hidden");
  };

  btnCancel.onclick = closeModal;
  btnClose.onclick = closeModal;

  // 確定 → 画像送信
  btnConfirm.onclick = async () => {
    closeModal();

    const formData = new FormData();
    formData.append("image", file);

    try {
      const res = await fetch("/yk/predict", { method: "POST", body: formData });
      const data = await res.json();
  
      // select 初期化
      select.style.display = "none";
      select.innerHTML = "";
      input.value = "";
  
      if (data.success) {
  
        if (data.labels && data.labels.length > 0) {


// 数字を削除してラベル名だけにする
const cleanedLabels = data.labels.map(label => label.replace(/^\d+\s*/, ''));

  
// detectedNames はすでに cleanedLabels を正規化した配列
let detectedNames = cleanedLabels.map(l => normalizeDrugName(l));

// 重複を除く
detectedNames = [...new Set(detectedNames)];

// アラート表示
alert('以下の薬剤が検出されました:\n' + detectedNames.join('\n'));

// select 表示
select.style.display = "inline-block";

// option 追加
detectedNames.forEach(name => {
  const option = document.createElement("option");
  option.value = name;
  option.textContent = name;
  select.appendChild(option);
});

// input 初期値は最初の option
input.value = select.options[0].value;
saveSearchHistory(input.value);

// 選択が変わったら input に反映
select.onchange = () => {
  input.value = select.value;  // normalize 済みなので再度は不要
  saveSearchHistory(select.value);
  updateSuggestions();
};

updateSuggestions();
  
        } else {
          input.value = "検出できませんでした";
          select.style.display = "none";
          console.log("検出できませんでした");
        }
      } else {
        alert("Error: " + data.error);
      }
    } catch (err) {
      alert("通信エラー: " + err.message);
    }
  }
});

  // フッタークリックでモーダル表示
  footer.addEventListener('click', () => {
    if (selectedDrugs.size === 0) return;
    renderSelectedList();
    modal.classList.remove('hidden');
  });

  // モーダル内の選択薬剤リスト描画関数
  function renderSelectedList() {
    if (selectedDrugs.size === 0) {
      selectedList.innerHTML = '<li>選択中の薬剤はありません</li>';
      return;
    }

    selectedList.innerHTML = [...selectedDrugs.keys()].map(name => `
      <li>
        <span>${name}</span>
        <button class="remove-selected" data-name="${name}">削除</button>
      </li>
    `).join('');

    // 削除ボタンのイベント設定
    selectedList.querySelectorAll('.remove-selected').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.name;
        selectedDrugs.delete(name);
        countEl.textContent = selectedDrugs.size;
        renderSelectedList();
        renderSuggestionsButtons();
      });
    });
  }

  //患者ID入力
  const patientIdInput = document.getElementById('patientIdInput');

  sendBtn.addEventListener('click', () => {
    const patientId = patientIdInput.value.trim();
    const selected = [...selectedDrugs.keys()];
  
    if (!patientId) {
      alert('患者IDを入力してください');
      return;
    }
  
    if (selected.length === 0) {
      alert('薬剤が選択されていません。');
      return;
    }
  
    // 実際の送信処理（仮）
    console.log('送信する患者ID:', patientId);
    console.log('送信する薬剤:', selected);
    alert(`患者ID: ${patientId} に ${selected.length} 件の薬剤を送信しました（仮）`);

    alert('以下の薬剤を送信しました:\n' + selected.join('\n'));
  
    modal.classList.add('hidden');
  });


  // 候補リストの選択ボタンテキスト更新関数
  function renderSuggestionsButtons() {
    document.querySelectorAll('.select-button').forEach(btn => {
      const name = btn.dataset.name;
      btn.textContent = selectedDrugs.has(name) ? '解除' : '選択';
    });
  }

  // モーダルの閉じるボタン
  closeModalBtn.addEventListener('click', () => {
    modal.classList.add('hidden');
  });

  // 編集モーダル処理
  // 編集対象の薬剤データを保持する変数
  document.getElementById('closeModalBtn').addEventListener('click', () => {
    document.getElementById('editDrugModal').classList.add('hidden');
  });

let currentEditingDrugName = null;

// 編集ボタンにイベントを設定
document.addEventListener('click', (event) => {
  if (event.target.classList.contains('edit-btn')) {
    const drugName = event.target.getAttribute('data-drug-name');
    currentEditingDrugName = drugName;

    console.log('edit-btn data-drug-name:', drugName);

    // 薬剤情報を取得
    const url = `/yk/api/drug/${encodeURIComponent(drugName)}`;

    fetch(`/yk/api/drug?name=${encodeURIComponent(drugName)}`)
  .then(res => {
    if (!res.ok) return res.text().then(text => { throw new Error(text) });
    return res.json();
  })
  .then(drug => {
    document.getElementById('editDrugName').value = drug.name;
    document.getElementById('editDrugUsage').value = drug.usage || '';
    document.getElementById('editDrugRoute').value = drug.route || '';
    document.getElementById('editDrugSideEffects').value = drug.sideEffects || '';
    document.getElementById('editDrugMonitoring').value = drug.monitoring || '';
    document.getElementById('editDrugMixture').value = drug.mixture || '';
    document.getElementById('editDrugStorage').value = drug.storage || '';
    document.getElementById('editDrugModal').classList.remove('hidden');
  })
  .catch(err => alert(err.message));

  }
});

// 編集完了ボタン
document.getElementById('editDrugBtn').addEventListener('click', async () => {
  const updatedDrug = {
    name: document.getElementById('editDrugName').value.trim(),
    usage: document.getElementById('editDrugUsage').value.trim(),
    route: document.getElementById('editDrugRoute').value.trim(),
    sideEffects: document.getElementById('editDrugSideEffects').value.trim(),
    monitoring: document.getElementById('editDrugMonitoring').value.trim(),
    mixture: document.getElementById('editDrugMixture').value.trim(),
    storage: document.getElementById('editDrugStorage').value.trim(),
  };

  const res = await fetch('/yk/custom/edit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ originalName: currentEditingDrugName, updatedDrug })
  });

  if (res.ok) {
    alert('編集が完了しました');
    document.getElementById('editDrugModal').classList.add('hidden');
    updateSuggestions();
  } else {
    alert('編集に失敗しました');
  }
});

  // 薬剤追加モーダル処理
  document.getElementById('closeModalBtn').addEventListener('click', () => {
    document.getElementById('addDrugModal').classList.add('hidden');
  });
  
  document.getElementById('submitDrugBtn').addEventListener('click', async () => {
    const newDrug = {
      name: document.getElementById('newDrugName').value.trim(),
      usage: document.getElementById('newDrugUsage').value.trim(),
      route: document.getElementById('newDrugRoute').value.trim(),
      sideEffects: document.getElementById('newDrugSideEffects').value.trim(),
      monitoring: document.getElementById('newDrugMonitoring').value.trim(),
      mixture: document.getElementById('newDrugMixture').value.trim(),
      storage: document.getElementById('newDrugStorage').value.trim(),
    };
  
    // POSTリクエストで送信
    const res = await fetch('/yk/custom/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newDrug),
    });
  
    if (res.ok) {
      alert('薬剤を追加しました');
      document.getElementById('addDrugModal').classList.add('hidden');
      input.value = newDrug.name;
      updateSuggestions(); // 追加後に再検索
    } else {
      alert('追加に失敗しました');
    }
  });


const HISTORY_KEY = 'drugSearchHistory';

// 履歴保存
function saveSearchHistory(term) {
  if (!term.trim()) return;
  term = normalizeDrugName(term); // ←正規化
  let history = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];

  history = history.filter(item => item !== term);
  history.unshift(term);

  if (history.length > 10) history = history.slice(0, 10);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderSearchHistory();
}

function renderSearchHistory() {
  const historyContainer = document.getElementById('searchHistory');
  const history = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];

  historyContainer.innerHTML = history.map(term => `
    <div class="history-item">
      <button class="history-tag">${term}</button>
      <button class="delete-history" data-term="${term}">×</button>
    </div>
  `).join('');

  historyContainer.querySelectorAll('.history-tag').forEach(btn => {
    btn.addEventListener('click', () => {
      const existing = input.value.trim();
      const term = btn.textContent;
  
      if (existing) {
        // 既に同じ語が含まれていたら追加しない
        // ペース区切りで追加
        input.value = existing + ' ' + term;
      } else {
        input.value = term;
      }
      updateSuggestions();
    });
  });
  
  // 履歴削除ボタン
historyContainer.querySelectorAll('.delete-history').forEach(btn => {
  btn.addEventListener('click', () => {
    const term = btn.dataset.term;
    let history = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    history = history.filter(item => item !== term);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    renderSearchHistory(); // 再描画
  });
});

}

const clearHistoryBtn = document.getElementById('clearHistoryBtn');

clearHistoryBtn.addEventListener('click', () => {
  if (confirm('すべての検索履歴を削除しますか？')) {
    localStorage.removeItem(HISTORY_KEY);
    renderSearchHistory();
  }
});

const tags = new Set();

const clearInputBtn = document.getElementById('clearInputBtn');

clearInputBtn.addEventListener('click', () => {
  input.value = '';
  updateSuggestions();
});


function updateSuggestionsFromData(data) {
  resultCount.textContent = `該当件数: ${data.length} 件`;
  // ←ここでsuggestions.innerHTMLを更新する処理を入れる
  saveSearchHistory(input.value.trim());
}

// 「ジ」と「ジ」などを同じとみなす
function normalizeDrugName(name) {
  if (!name) return '';
  // NFKCで濁点の分離・合成差を吸収
  return name.normalize('NFKC');
}


  // ページロード時の初期表示
  countEl.textContent = '0';
  suggestions.innerHTML = '<li>薬剤名を入力すると候補が表示されます</li>';
});

document.getElementById('logoutBtn').addEventListener('click', () => {
  if (confirm('ログアウトしますか？')) {
    window.location.href = '/yk/logout'; // Expressのルートへ遷移
  }
});
