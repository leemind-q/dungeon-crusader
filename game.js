// ═══════════════════════════════════════════════════════════════
// 던전 크루세이더 — AI Text Adventure Engine
// Pollinations AI (무료, API 키 불필요) 기반
// ═══════════════════════════════════════════════════════════════

// ─── 게임 상태 ────────────────────────────────────────────────────
const gameState = {
  genre: '',
  genreLabel: '',
  customPrompt: '',
  turn: 1,
  hp: 100,
  maxHp: 100,
  gold: 0,
  inventory: [],
  history: [],
  location: '시작 지점',
  currentNarrative: '',
  currentChoices: [],
  isGenerating: false
};

// ─── 장르 설정 ────────────────────────────────────────────────────
const GENRES = {
  'dark-fantasy': {
    label: '다크 판타지',
    prompt: '어둠에 잠식된 왕국에서 시작하는 다크 판타지 모험. 검과 마법, 몬스터, 고대 유적이 등장하는 중세풍 세계.',
    imgStyle: 'dark fantasy art, medieval, atmospheric, dramatic lighting, painterly'
  },
  'scifi': {
    label: 'SF 정거장',
    prompt: '외계 행성에 불시착한 우주 정거장 생존자의 이야기. 외계 생명체, 고철 기술, 미지의 행성 탐험.',
    imgStyle: 'sci-fi concept art, alien planet, cinematic, neon accents, detailed'
  },
  'apocalypse': {
    label: '포스트 아포칼립스',
    prompt: '핵전쟁 후 폐허가 된 도시에서 살아남는 생존자의 이야기. 방사능, 약탈자, 잔해 속의 희망.',
    imgStyle: 'post-apocalyptic concept art, wasteland, ruins, dramatic sky, gritty'
  },
  'mystery': {
    label: '미스터리',
    prompt: '사라진 탐정이 남긴 단서를 따라가는 추리 이야기. 의문의 사건, 비밀 조직, 숨겨진 진실.',
    imgStyle: 'noir mystery art, dark city, moody lighting, cinematic, atmospheric'
  }
};

// ─── DOM 참조 ─────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const startScreen = $('start-screen');
const gameScreen = $('game-screen');
const narrativeContent = $('narrative-content');
const choicesEl = $('choices');
const sceneImg = $('scene-img');
const sceneLocation = $('scene-location');
const sceneTurn = $('scene-turn');
const hpBar = $('hp-bar');
const hpText = $('hp-text');
const goldText = $('gold-text');
const invDisplay = $('inv-display');

// ─── 초기화 ────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // 장르 카드 클릭
  document.querySelectorAll('.genre-card').forEach(card => {
    card.addEventListener('click', () => {
      const genre = card.dataset.genre;
      startGame(genre);
    });
  });

  // 직접 입력
  $('custom-start').addEventListener('click', () => {
    const prompt = window.prompt('어떤 이야기를 원하시나요?\n예: 용사가 마왕성에 잠입하는 이야기');
    if (prompt && prompt.trim()) {
      startGame('custom', prompt.trim());
    }
  });

  // 액션 버튼
  $('save-btn').addEventListener('click', saveGame);
  $('load-btn').addEventListener('click', loadGame);
  $('restart-btn').addEventListener('click', () => {
    if (confirm('새 게임을 시작하시겠습니까? 현재 진행 상황이 사라집니다.')) {
      resetGame();
    }
  });

  // 자동 저장된 게임 확인
  const saved = localStorage.getItem('dungeon-crusader-save');
  if (saved) {
    showToast('💾 저장된 게임이 있습니다. 상단 "불러오기"로 이어서 가능.');
  }
});

// ─── 게임 시작 ──────────────────────────────────────────────────────
async function startGame(genre, customPrompt) {
  gameState.genre = genre;
  gameState.customPrompt = customPrompt || '';

  if (genre === 'custom') {
    gameState.genreLabel = '커스텀';
    $('game-subtitle').textContent = customPrompt.slice(0, 40);
  } else {
    gameState.genreLabel = GENRES[genre].label;
    $('game-subtitle').textContent = `${GENRES[genre].label} — AI Text Adventure`;
  }

  startScreen.style.display = 'none';
  gameScreen.style.display = 'flex';
  gameScreen.style.flexDirection = 'column';

  updateStatus();
  await generateScene();
}

// ─── 씬 생성 (AI) ──────────────────────────────────────────────────
async function generateScene(choiceAction) {
  if (gameState.isGenerating) return;
  gameState.isGenerating = true;

  // UI 초기화
  narrativeContent.innerHTML = '<div class="loading-dots"><span></span><span></span><span></span></div>';
  choicesEl.innerHTML = '';
  sceneImg.classList.add('loading');

  try {
    // 프롬프트 구성
    const prompt = buildPrompt(choiceAction);

    // 텍스트 생성 (Pollinations text API)
    const textResponse = await fetchText(prompt);

    // 텍스트 파싱
    const parsed = parseResponse(textResponse);

    // 상태 업데이트
    if (parsed.hp !== undefined) gameState.hp = Math.max(0, Math.min(gameState.maxHp, parsed.hp));
    if (parsed.gold !== undefined) gameState.gold = Math.max(0, parsed.gold);
    if (parsed.location) gameState.location = parsed.location;
    if (parsed.itemsAdded) {
      parsed.itemsAdded.forEach(item => {
        if (!gameState.inventory.includes(item)) gameState.inventory.push(item);
      });
    }

    gameState.currentNarrative = parsed.narrative;
    gameState.currentChoices = parsed.choices;

    // 히스토리 저장
    gameState.history.push({
      turn: gameState.turn,
      narrative: parsed.narrative,
      location: parsed.location
    });

    // 이미지 생성 (비동기, 텍스트 먼저 표시)
    generateImage(parsed.imagePrompt || parsed.narrative);

    // 텍스트 타이핑 효과
    narrativeContent.innerHTML = '';
    await typeText(parsed.narrative);

    // 선택지 렌더링
    renderChoices(parsed.choices);

    // 상태바 업데이트
    updateStatus();

    gameState.turn++;
    sceneTurn.textContent = `턴 ${gameState.turn}`;

  } catch (e) {
    console.error('Scene generation failed:', e);
    narrativeContent.innerHTML = `<p>⚠️ 이야기 생성 중 오류가 발생했습니다.</p><p style="color:var(--text-dim);font-size:12px;margin-top:8px">${e.message}</p><p style="margin-top:8px"><button class="action-btn" onclick="generateScene()">다시 시도</button></p>`;
  } finally {
    gameState.isGenerating = false;
  }
}

// ─── 프롬프트 빌더 ─────────────────────────────────────────────────
function buildPrompt(choiceAction) {
  const genreData = gameState.genre === 'custom'
    ? { prompt: gameState.customPrompt, imgStyle: 'atmospheric concept art, cinematic, detailed' }
    : GENRES[gameState.genre];

  const history = gameState.history.slice(-3).map(h =>
    `[턴 ${h.turn} — ${h.location}]: ${h.narrative.slice(0, 200)}`
  ).join('\n');

  const action = choiceAction ? `\n\n플레이어의 선택: "${choiceAction}"` : '';

  return `당신은 텍스트 어드벤처 게임의 게임마스터입니다. 한국어로 응답해주세요.

[세계관]
${genreData.prompt}

[현재 상태]
HP: ${gameState.hp}/${gameState.maxHp}, 골드: ${gameState.gold}골드
소지품: ${gameState.inventory.length > 0 ? gameState.inventory.join(', ') : '없음'}
턴: ${gameState.turn}

[최근 이야기]
${history || '— 게임 시작 —'}

${action}

[지시사항]
1. 플레이어의 선택에 따라 다음 장면을 3~5문장의 한국어 내러티브로 서술하세요.
2. 긴장감, 분위기 묘사를 포함하세요.
3. 반드시 아래 JSON 형식으로만 응답하세요:

{
  "narrative": "이야기 텍스트 (3~5문장)",
  "location": "현재 위치 (짧은 명사구)",
  "choices": ["선택지 1", "선택지 2", "선택지 3"],
  "hp": 현재HP숫자,
  "gold": 현재골드숫자,
  "itemsAdded": ["새로 얻은 아이템" 또는 빈 배열],
  "imagePrompt": "이 장면의 영어 이미지 프롬프트 (1문장, ${genreData.imgStyle} 스타일)"
}

주의: 선택지는 항상 3개, 서로 다른 접근 방식(전투/교섭/탐험 등)을 제시하세요. HP와 골드는 이전 값에서 변화가 있을 때만 포함, 없으면 이전 값을 그대로.`;
}

// ─── 텍스트 API 호출 (Pollinations) ─────────────────────────────────
async function fetchText(prompt) {
  // Pollinations text API (무료, 키 불필요)
  const url = 'https://text.pollinations.ai/' + encodeURIComponent(prompt);

  const resp = await fetch(url, {
    method: 'GET',
    headers: { 'Accept': 'text/plain' }
  });

  if (!resp.ok) {
    throw new Error(`API 오류: ${resp.status}`);
  }

  return await resp.text();
}

// ─── 응답 파싱 ─────────────────────────────────────────────────────
function parseResponse(text) {
  // JSON 추출 시도
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const data = JSON.parse(jsonMatch[0]);

      return {
        narrative: data.narrative || '...',
        location: data.location || gameState.location,
        choices: Array.isArray(data.choices) ? data.choices.slice(0, 3) : ['앞으로 나아간다', '주변을 살핀다', '잠시 쉰다'],
        hp: typeof data.hp === 'number' ? data.hp : gameState.hp,
        gold: typeof data.gold === 'number' ? data.gold : gameState.gold,
        itemsAdded: Array.isArray(data.itemsAdded) ? data.itemsAdded : [],
        imagePrompt: data.imagePrompt || data.narrative
      };
    } catch (e) {
      // JSON 파싱 실패 — 텍스트에서 추출
    }
  }

  // 폴백: 텍스트를 그대로 사용
  const lines = text.trim().split('\n').filter(l => l.trim());
  return {
    narrative: lines.slice(0, 5).join(' ') || '앞으로 나아갑니다.',
    location: gameState.location,
    choices: ['앞으로 나아간다', '주변을 살핀다', '잠시 쉰다'],
    hp: gameState.hp,
    gold: gameState.gold,
    itemsAdded: [],
    imagePrompt: lines[0] || 'fantasy adventure scene'
  };
}

// ─── 이미지 생성 (Pollinations) ────────────────────────────────────
async function generateImage(prompt) {
  try {
    // 이미지 프롬프트 정제
    const cleanPrompt = prompt.replace(/[^a-zA-Z0-9\s,]/g, ' ').slice(0, 200);
    const seed = Math.floor(Math.random() * 1000000);
    const imgUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=800&height=450&seed=${seed}&nologo=true`;

    // 이미지 로드
    const img = new Image();
    img.onload = () => {
      sceneImg.src = imgUrl;
      sceneImg.classList.remove('loading');
    };
    img.onerror = () => {
      // 이미지 로드 실패 — 기본 배경 유지
      sceneImg.src = '';
      sceneImg.classList.remove('loading');
    };
    img.src = imgUrl;
  } catch (e) {
    sceneImg.classList.remove('loading');
  }
}

// ─── 타이핑 효과 ───────────────────────────────────────────────────
async function typeText(text) {
  const paragraphs = text.split('\n').filter(p => p.trim());
  if (paragraphs.length === 0) paragraphs.push(text);

  for (const para of paragraphs) {
    const p = document.createElement('p');
    narrativeContent.appendChild(p);

    for (let i = 0; i < para.length; i++) {
      p.textContent += para[i];
      // 한글은 2~3글자씩 빠르게
      if (i % 2 === 0) {
        await sleep(15);
      }
    }
  }

  // 커서 추가 후 제거
  const cursor = document.createElement('span');
  cursor.className = 'typing-cursor';
  narrativeContent.appendChild(cursor);
  await sleep(300);
  cursor.remove();
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ─── 선택지 렌더링 ─────────────────────────────────────────────────
function renderChoices(choices) {
  choicesEl.innerHTML = '';

  choices.forEach((choice, i) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';

    // textContent 사용 — AI 생성 텍스트는 외부 데이터이므로 XSS 방지
    const num = document.createElement('span');
    num.className = 'choice-num';
    num.textContent = i + 1;
    const text = document.createElement('span');
    text.className = 'choice-text';
    text.textContent = choice;

    btn.appendChild(num);
    btn.appendChild(text);

    btn.addEventListener('click', () => {
      // 모든 버튼 비활성화
      choicesEl.querySelectorAll('.choice-btn').forEach(b => b.disabled = true);
      generateScene(choice);
    });
    choicesEl.appendChild(btn);
  });

  // 키보드 1/2/3 단축키
  document.onkeydown = (e) => {
    const num = parseInt(e.key);
    if (num >= 1 && num <= choices.length) {
      const btns = choicesEl.querySelectorAll('.choice-btn');
      if (btns[num - 1] && !btns[num - 1].disabled) {
        btns[num - 1].click();
      }
    }
  };
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ─── 상태바 업데이트 ───────────────────────────────────────────────
function updateStatus() {
  const hpPct = (gameState.hp / gameState.maxHp) * 100;
  hpBar.style.width = hpPct + '%';
  hpText.textContent = `${gameState.hp}/${gameState.maxHp}`;
  goldText.textContent = gameState.gold;

  sceneLocation.textContent = gameState.location;

  // 인벤토리
  invDisplay.innerHTML = '';
  if (gameState.inventory.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'inv-item empty';
    empty.textContent = '비어있음';
    invDisplay.appendChild(empty);
  } else {
    gameState.inventory.slice(0, 5).forEach(item => {
      const el = document.createElement('span');
      el.className = 'inv-item';
      el.textContent = item;
      invDisplay.appendChild(el);
    });
    if (gameState.inventory.length > 5) {
      const more = document.createElement('span');
      more.className = 'inv-item';
      more.textContent = `+${gameState.inventory.length - 5}`;
      invDisplay.appendChild(more);
    }
  }
}

// ─── 저장 / 불러오기 ───────────────────────────────────────────────
function saveGame() {
  const data = {
    ...gameState,
    savedAt: new Date().toISOString()
  };
  localStorage.setItem('dungeon-crusader-save', JSON.stringify(data));
  showToast('💾 게임이 저장되었습니다.');
}

function loadGame() {
  const saved = localStorage.getItem('dungeon-crusader-save');
  if (!saved) {
    showToast('📂 저장된 게임이 없습니다.');
    return;
  }

  try {
    const data = JSON.parse(saved);
    Object.assign(gameState, data);
    gameState.isGenerating = false;

    startScreen.style.display = 'none';
    gameScreen.style.display = 'flex';
    gameScreen.style.flexDirection = 'column';

    updateStatus();
    narrativeContent.innerHTML = '';
    const p = document.createElement('p');
    p.textContent = gameState.currentNarrative || '이야기를 불러왔습니다.';
    narrativeContent.appendChild(p);
    renderChoices(gameState.currentChoices);
    sceneTurn.textContent = `턴 ${gameState.turn}`;

    showToast('📂 게임을 불러왔습니다.');
  } catch (e) {
    showToast('⚠️ 저장 파일이 손상되었습니다.');
  }
}

function resetGame() {
  localStorage.removeItem('dungeon-crusader-save');
  Object.assign(gameState, {
    genre: '', genreLabel: '', customPrompt: '',
    turn: 1, hp: 100, maxHp: 100, gold: 0,
    inventory: [], history: [], location: '시작 지점',
    currentNarrative: '', currentChoices: [], isGenerating: false
  });
  gameScreen.style.display = 'none';
  startScreen.style.display = 'flex';
  startScreen.style.flexDirection = 'column';
  document.onkeydown = null;
}

// ─── 토스트 ────────────────────────────────────────────────────────
function showToast(message) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s';
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ─── HP 체크 (사망 처리) ───────────────────────────────────────────
function checkDeath() {
  if (gameState.hp <= 0) {
    narrativeContent.innerHTML = `
      <p style="color: var(--hp); font-weight: 700; font-size: 16px;">💀 당신은 쓰러졌습니다...</p>
      <p style="margin-top: 8px; color: var(--text-dim);">턴 ${gameState.turn}에서의 모험이 끝났습니다.</p>
    `;
    choicesEl.innerHTML = `
      <button class="choice-btn" onclick="resetGame()">
        <span class="choice-num">↻</span>
        <span class="choice-text">새 모험 시작하기</span>
      </button>
    `;
    return true;
  }
  return false;
}

// generateScene 후 사망 체크 추가
const originalGenerateScene = generateScene;
generateScene = async function(...args) {
  await originalGenerateScene.apply(this, args);
  checkDeath();
};
