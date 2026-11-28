
(() => {
  "use strict";

  const B = ["০","১","২","৩","৪","৫","৬","৭","৮","৯"];
  const LEVELS = {
    easy: { label: "সহজ", remove: 36 },
    medium: { label: "মাঝারি", remove: 43 },
    hard: { label: "কঠিন", remove: 49 },
    expert: { label: "এক্সপার্ট", remove: 53 }
  };

  const SAVE_KEY = "sudoku-bd-save-v1";
  const THEME_KEY = "sudoku-bd-theme-v1";

  const boardEl = document.getElementById("board");
  const timerEl = document.getElementById("timer");
  const mistakesEl = document.getElementById("mistakes");
  const hintsEl = document.getElementById("hints");
  const progressTextEl = document.getElementById("progressText");
  const progressBarEl = document.getElementById("progressBar");
  const notesButton = document.getElementById("notesButton");
  const notesState = document.getElementById("notesState");
  const pauseScreen = document.getElementById("pauseScreen");
  const modal = document.getElementById("modal");
  const toast = document.getElementById("toast");

  let timerId = null;
  let toastId = null;

  let state = freshState();

  function freshState() {
    return {
      level: "medium",
      puzzle: Array(81).fill(0),
      solution: Array(81).fill(0),
      values: Array(81).fill(0),
      notes: Array.from({length:81}, () => []),
      selected: null,
      mistakes: 0,
      hints: 3,
      seconds: 0,
      notesMode: false,
      paused: false,
      completed: false,
      history: []
    };
  }

  function bn(value) {
    return String(value).replace(/\d/g, d => B[Number(d)]);
  }

  function formatTime(total) {
    const m = String(Math.floor(total / 60)).padStart(2,"0");
    const s = String(total % 60).padStart(2,"0");
    return bn(`${m}:${s}`);
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function valid(board,row,col,num) {
    for (let i=0;i<9;i++) {
      if (board[row][i] === num || board[i][col] === num) return false;
    }
    const br = Math.floor(row/3)*3;
    const bc = Math.floor(col/3)*3;
    for (let r=br;r<br+3;r++) {
      for (let c=bc;c<bc+3;c++) {
        if (board[r][c] === num) return false;
      }
    }
    return true;
  }

  function fill(board) {
    for (let r=0;r<9;r++) {
      for (let c=0;c<9;c++) {
        if (board[r][c] === 0) {
          for (const n of shuffle([1,2,3,4,5,6,7,8,9])) {
            if (valid(board,r,c,n)) {
              board[r][c] = n;
              if (fill(board)) return true;
              board[r][c] = 0;
            }
          }
          return false;
        }
      }
    }
    return true;
  }

  function countSolutions(board, limit=2) {
    let count = 0;

    function solve() {
      if (count >= limit) return;

      let row = -1, col = -1, best = null;
      for (let r=0;r<9;r++) {
        for (let c=0;c<9;c++) {
          if (board[r][c] !== 0) continue;
          const candidates = [];
          for (let n=1;n<=9;n++) if (valid(board,r,c,n)) candidates.push(n);
          if (!candidates.length) return;
          if (!best || candidates.length < best.length) {
            best = candidates;
            row = r;
            col = c;
          }
        }
      }

      if (!best) {
        count++;
        return;
      }

      for (const n of best) {
        board[row][col] = n;
        solve();
        board[row][col] = 0;
        if (count >= limit) return;
      }
    }

    solve();
    return count;
  }

  function createPuzzle(level) {
    const solution = Array.from({length:9}, () => Array(9).fill(0));
    fill(solution);

    const puzzle = solution.map(row => [...row]);
    const positions = shuffle(Array.from({length:81}, (_,i) => i));
    let removed = 0;

    for (const pos of positions) {
      if (removed >= LEVELS[level].remove) break;
      const r = Math.floor(pos/9);
      const c = pos%9;
      const keep = puzzle[r][c];
      puzzle[r][c] = 0;

      if (countSolutions(puzzle.map(row => [...row])) !== 1) {
        puzzle[r][c] = keep;
      } else {
        removed++;
      }
    }

    return { puzzle:puzzle.flat(), solution:solution.flat() };
  }

  function snapshot() {
    return {
      values:[...state.values],
      notes:state.notes.map(x => [...x]),
      mistakes:state.mistakes,
      hints:state.hints
    };
  }

  function newGame(level=state.level) {
    stopTimer();
    showToast("নতুন পাজল তৈরি হচ্ছে…");

    setTimeout(() => {
      const game = createPuzzle(level);
      state = {
        ...freshState(),
        level,
        puzzle:game.puzzle,
        solution:game.solution,
        values:[...game.puzzle]
      };
      hideModal();
      render();
      updateUI();
      startTimer();
      save();
      showToast(`${LEVELS[level].label} পাজল শুরু হয়েছে`);
    }, 30);
  }

  function render() {
    boardEl.innerHTML = "";

    state.values.forEach((value,index) => {
      const row = Math.floor(index/9);
      const col = index%9;
      const cell = document.createElement("button");

      cell.type = "button";
      cell.className = "cell";
      cell.dataset.index = index;
      cell.dataset.row = row;
      cell.dataset.col = col;
      cell.setAttribute("role","gridcell");
      cell.setAttribute("aria-label", `${bn(row+1)} নম্বর সারি, ${bn(col+1)} নম্বর কলাম`);

      if (state.puzzle[index]) cell.classList.add("given");

      if (value) {
        cell.textContent = B[value];
      } else if (state.notes[index].length) {
        const notes = document.createElement("span");
        notes.className = "notes-grid";
        for (let n=1;n<=9;n++) {
          const s = document.createElement("span");
          s.textContent = state.notes[index].includes(n) ? B[n] : "";
          notes.appendChild(s);
        }
        cell.appendChild(notes);
      }

      cell.addEventListener("click", () => {
        if (state.paused || state.completed) return;
        state.selected = index;
        highlight();
      });

      boardEl.appendChild(cell);
    });

    highlight();
  }

  function highlight() {
    const cells = [...boardEl.children];
    cells.forEach(c => c.classList.remove("selected","related","same"));
    if (state.selected === null) return;

    const sr = Math.floor(state.selected/9);
    const sc = state.selected%9;
    const sv = state.values[state.selected];

    cells.forEach((cell,index) => {
      const r = Math.floor(index/9);
      const c = index%9;
      const sameBox = Math.floor(r/3) === Math.floor(sr/3) && Math.floor(c/3) === Math.floor(sc/3);
      if (r === sr || c === sc || sameBox) cell.classList.add("related");
      if (sv && state.values[index] === sv) cell.classList.add("same");
    });

    cells[state.selected]?.classList.add("selected");
  }

  function putNumber(number) {
    if (state.selected === null || state.paused || state.completed) {
      showToast("প্রথমে একটি খালি ঘর নির্বাচন করুন");
      return;
    }

    const i = state.selected;
    if (state.puzzle[i]) {
      showToast("এই সংখ্যাটি পরিবর্তন করা যাবে না");
      return;
    }

    state.history.push(snapshot());

    if (state.notesMode) {
      const notes = state.notes[i];
      const p = notes.indexOf(number);
      if (p >= 0) notes.splice(p,1);
      else notes.push(number);
      notes.sort((a,b) => a-b);
      render();
      updateUI();
      save();
      return;
    }

    if (number !== state.solution[i]) {
      state.mistakes++;
      state.values[i] = number;
      state.notes[i] = [];
      render();
      boardEl.children[i]?.classList.add("error");
      updateUI();
      save();

      if (state.mistakes >= 3) {
        setTimeout(gameOver, 350);
      } else {
        setTimeout(() => {
          if (!state.completed) {
            state.values[i] = 0;
            render();
            updateUI();
            save();
          }
        }, 420);
      }
      return;
    }

    state.values[i] = number;
    state.notes[i] = [];
    clearPeerNotes(i,number);
    render();
    updateUI();
    save();
    checkWin();
  }

  function clearPeerNotes(index,number) {
    const row = Math.floor(index/9);
    const col = index%9;
    const br = Math.floor(row/3)*3;
    const bc = Math.floor(col/3)*3;

    state.notes.forEach((notes,i) => {
      const r = Math.floor(i/9);
      const c = i%9;
      if (r === row || c === col || (r>=br && r<br+3 && c>=bc && c<bc+3)) {
        const p = notes.indexOf(number);
        if (p >= 0) notes.splice(p,1);
      }
    });
  }

  function erase() {
    if (state.selected === null || state.paused || state.completed) return;
    const i = state.selected;
    if (state.puzzle[i]) return;
    if (!state.values[i] && !state.notes[i].length) return;

    state.history.push(snapshot());
    state.values[i] = 0;
    state.notes[i] = [];
    render();
    updateUI();
    save();
  }

  function undo() {
    if (state.paused || state.completed) return;
    const prev = state.history.pop();
    if (!prev) return;

    state.values = prev.values;
    state.notes = prev.notes;
    state.mistakes = prev.mistakes;
    state.hints = prev.hints;
    render();
    updateUI();
    save();
  }

  function hint() {
    if (state.paused || state.completed) return;
    if (state.hints <= 0) {
      showToast("আর কোনো ইঙ্গিত বাকি নেই");
      return;
    }

    let candidates = state.values
      .map((v,i) => (!v && !state.puzzle[i] ? i : -1))
      .filter(i => i >= 0);

    if (!candidates.length) return;

    let i = state.selected;
    if (i === null || state.values[i] || state.puzzle[i]) {
      i = candidates[Math.floor(Math.random()*candidates.length)];
    }

    state.history.push(snapshot());
    const number = state.solution[i];
    state.values[i] = number;
    state.notes[i] = [];
    state.selected = i;
    state.hints--;
    clearPeerNotes(i,number);
    render();
    boardEl.children[i]?.classList.add("hint");
    updateUI();
    save();
    checkWin();
  }

  function toggleNotes() {
    if (state.paused || state.completed) return;
    state.notesMode = !state.notesMode;
    updateUI();
    save();
    showToast(state.notesMode ? "নোট মোড চালু হয়েছে" : "নোট মোড বন্ধ হয়েছে");
  }

  function togglePause(forceResume=false) {
    if (state.completed) return;
    state.paused = forceResume ? false : !state.paused;
    pauseScreen.hidden = !state.paused;

    if (state.paused) stopTimer();
    else startTimer();

    save();
  }

  function checkWin() {
    if (state.values.every((v,i) => v === state.solution[i])) {
      state.completed = true;
      stopTimer();
      updateUI();
      save();
      document.getElementById("modalTitle").textContent = "পাজল সম্পন্ন!";
      document.getElementById("modalText").textContent = "দারুণ! আপনি সফলভাবে পাজলটি শেষ করেছেন।";
      document.getElementById("finalTime").textContent = formatTime(state.seconds);
      document.getElementById("finalMistakes").textContent = bn(state.mistakes);
      document.getElementById("finalLevel").textContent = LEVELS[state.level].label;
      modal.hidden = false;
    }
  }

  function gameOver() {
    state.completed = true;
    stopTimer();
    save();
    document.getElementById("modalTitle").textContent = "গেম শেষ";
    document.getElementById("modalText").textContent = "তিনটি ভুল হয়েছে। নতুন পাজল দিয়ে আবার চেষ্টা করুন।";
    document.getElementById("finalTime").textContent = formatTime(state.seconds);
    document.getElementById("finalMistakes").textContent = bn(state.mistakes);
    document.getElementById("finalLevel").textContent = LEVELS[state.level].label;
    modal.hidden = false;
  }

  function hideModal() {
    modal.hidden = true;
  }

  function updateUI() {
    timerEl.textContent = formatTime(state.seconds);
    mistakesEl.textContent = bn(state.mistakes);
    hintsEl.textContent = bn(state.hints);

    const emptyStart = state.puzzle.filter(v => !v).length;
    const filled = state.values.reduce((sum,v,i) => sum + (!state.puzzle[i] && v ? 1 : 0),0);
    const progress = emptyStart ? Math.round((filled/emptyStart)*100) : 0;

    progressTextEl.textContent = `${bn(progress)}%`;
    progressBarEl.style.width = `${progress}%`;

    notesButton.classList.toggle("active",state.notesMode);
    notesButton.setAttribute("aria-pressed",String(state.notesMode));
    notesState.textContent = state.notesMode ? "চালু" : "বন্ধ";

    document.getElementById("undoButton").disabled = !state.history.length;
    document.getElementById("hintButton").disabled = state.hints <= 0;

    document.querySelectorAll("[data-level]").forEach(btn => {
      btn.classList.toggle("active",btn.dataset.level === state.level);
    });

    const counts = Array(10).fill(0);
    state.values.forEach(v => { if (v) counts[v]++; });
    document.querySelectorAll("[data-number]").forEach(btn => {
      btn.disabled = counts[Number(btn.dataset.number)] >= 9;
    });
  }

  function startTimer() {
    if (timerId || state.paused || state.completed) return;
    timerId = setInterval(() => {
      state.seconds++;
      timerEl.textContent = formatTime(state.seconds);
      if (state.seconds % 5 === 0) save();
    },1000);
  }

  function stopTimer() {
    clearInterval(timerId);
    timerId = null;
  }

  function showToast(message) {
    clearTimeout(toastId);
    toast.textContent = message;
    toast.classList.add("show");
    toastId = setTimeout(() => toast.classList.remove("show"),1800);
  }

  function save() {
    try {
      localStorage.setItem(SAVE_KEY,JSON.stringify({
        ...state,
        history: state.history.slice(-30)
      }));
    } catch (_) {}
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!saved || !Array.isArray(saved.puzzle) || saved.puzzle.length !== 81) return false;
      state = {
        ...freshState(),
        ...saved,
        notes: Array.isArray(saved.notes) ? saved.notes : Array.from({length:81},()=>[]),
        history: Array.isArray(saved.history) ? saved.history : []
      };
      return true;
    } catch (_) {
      return false;
    }
  }

  function moveSelection(key) {
    if (state.selected === null) {
      state.selected = 0;
    } else {
      let r = Math.floor(state.selected/9);
      let c = state.selected%9;
      if (key === "ArrowUp") r = Math.max(0,r-1);
      if (key === "ArrowDown") r = Math.min(8,r+1);
      if (key === "ArrowLeft") c = Math.max(0,c-1);
      if (key === "ArrowRight") c = Math.min(8,c+1);
      state.selected = r*9+c;
    }
    highlight();
  }

  document.getElementById("newGameButton").addEventListener("click", () => newGame(state.level));
  document.getElementById("undoButton").addEventListener("click",undo);
  document.getElementById("eraseButton").addEventListener("click",erase);
  document.getElementById("notesButton").addEventListener("click",toggleNotes);
  document.getElementById("hintButton").addEventListener("click",hint);
  document.getElementById("pauseButton").addEventListener("click",() => togglePause());
  document.getElementById("resumeButton").addEventListener("click",() => togglePause(true));
  document.getElementById("playAgainButton").addEventListener("click",() => newGame(state.level));
  document.getElementById("closeModalButton").addEventListener("click",hideModal);

  document.getElementById("difficultyButtons").addEventListener("click",e => {
    const button = e.target.closest("[data-level]");
    if (!button) return;
    newGame(button.dataset.level);
  });

  document.getElementById("numberPad").addEventListener("click",e => {
    const button = e.target.closest("[data-number]");
    if (button) putNumber(Number(button.dataset.number));
  });

  document.addEventListener("keydown",e => {
    if (/^[1-9]$/.test(e.key)) putNumber(Number(e.key));
    else if (e.key === "Backspace" || e.key === "Delete") erase();
    else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      moveSelection(e.key);
    } else if (e.key.toLowerCase() === "n") toggleNotes();
    else if (e.key === " ") {
      e.preventDefault();
      togglePause();
    }
  });

  const themeButton = document.getElementById("themeButton");
  const themeIcon = document.getElementById("themeIcon");

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeIcon.textContent = theme === "dark" ? "☀" : "☾";
    localStorage.setItem(THEME_KEY,theme);
  }

  themeButton.addEventListener("click",() => {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });

  applyTheme(localStorage.getItem(THEME_KEY) || "light");
  document.getElementById("year").textContent = new Date().getFullYear();

  if (load()) {
    render();
    updateUI();
    pauseScreen.hidden = !state.paused;
    if (!state.paused && !state.completed) startTimer();
    showToast("আগের গেমটি পুনরুদ্ধার করা হয়েছে");
  } else {
    newGame("medium");
  }
})();
