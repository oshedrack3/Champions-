let pairingModalMode = null;
let pairingModalData = null;
let editingIndex = null;
let APP_MODE = "view";
let myCompetitions = [];
let currentCompetition = null;
let fixtureSquadRequestId = 0;
myTournaments = null;
let noticeScrollDirection = 1;
let selectedProfileImage = null;
let disciplinarySubmitting = false;
let disciplinaryReversalSubmitting = false;
let globalRankings = null;
let currentKnockoutRoundIndex = 1;
const STORE = "tournaments";
let noticeScrollTimer = null;
let noticeScrollIndex = 0;
let noticeInteractionTimeout = null;
let hallOfFameAdminData = null;
let submissionDeadlineInterval = null;
const submissionAlertedTournaments =
  new Set();
let noticesMemoryCache = null;
let noticesSyncChecked = false;

let teamsByTournament = {};
let tournamentRefreshRunning = false;
let tableCache = null;
let cachedTournamentId = null;

let tournamentRefreshQueued = false;

let currentTournament = null;
let currentReviewMatch = null;
let currentReviewSubmission = null;
let activeRequest = null;
let loadTimeout = null;
let tournamentEvents = null;
let notificationEvents = null;
let notifications = [];
let selectedCompetitionId = null;

let editingCompetitionId = null;
let publicTournaments = [];
let editingTeamId = null;
let currentPage = null;
let cupRound = 1;
let fixtures = [];
let fixturesLoaded = false;
let fixturesTournamentId = null;

let TournamentListStyle = "row";
const FetchGuard = {};

const RUN_KEYS = {
  LOAD_PUBLIC_TOURNAMENTS: "loadPublicTournaments",
};
const CallerGuard = {};
const CACHE_DB_NAME = "TournamentAppCache";
const CACHE_DB_VERSION = 1;

let cacheDBPromise = null;


function startGalaticoSplash() {
  const splash = document.getElementById("galaticoSplash");
  
  if (!splash) return;
  
  if (sessionStorage.getItem("galaticoSplashShown")) {
    splash.remove();
    return;
  }
  
  splash.style.display = "flex";
  sessionStorage.setItem("galaticoSplashShown", "true");
  
  const minimumDuration = 2600;
  const startTime = performance.now();
  
  function hideSplash() {
    const elapsed = performance.now() - startTime;
    const remaining = Math.max(0, minimumDuration - elapsed);
    
    setTimeout(() => {
      splash.classList.add("splash-hidden");
      
      setTimeout(() => {
        splash.remove();
      }, 750);
    }, remaining);
  }
  
  if (document.readyState === "complete") {
    hideSplash();
  } else {
    window.addEventListener("load", hideSplash, { once: true });
  }
}

startGalaticoSplash();

function openCacheDB() {
  if (cacheDBPromise) {
    return cacheDBPromise;
  }
  
  cacheDBPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(
      CACHE_DB_NAME,
      CACHE_DB_VERSION
    );
    
    request.onupgradeneeded = () => {
      const db = request.result;
      
      if (!db.objectStoreNames.contains("data")) {
        db.createObjectStore("data", {
          keyPath: "key"
        });
      }
    };
    
    request.onsuccess = () => {
      resolve(request.result);
    };
    
    request.onerror = () => {
      reject(request.error);
    };
  });
  
  return cacheDBPromise;
}

function getCacheKey(type, id = "") {
  const user = getCurrentUser();
  
  const uid = user?.uid || "guest";
  
  return `${uid}:${type}:${id}`;
}

async function getCachedData(type, id = "") {
  try {
    const db = await openCacheDB();
    
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(
        "data",
        "readonly"
      );
      
      const store = transaction.objectStore("data");
      
      const request = store.get(
        getCacheKey(type, id)
      );
      
      request.onsuccess = () => {
        resolve(request.result?.data ?? null);
      };
      
      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (err) {
    console.error(
      "Failed to read cache:",
      err
    );
    
    return null;
  }
}

async function saveCachedData(type, id, data) {
  try {
    const db = await openCacheDB();
    
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(
        "data",
        "readwrite"
      );
      
      const store = transaction.objectStore("data");
      
      store.put({
        key: getCacheKey(type, id),
        data,
        updatedAt: Date.now()
      });
      
      transaction.oncomplete = () => {
        resolve(true);
      };
      
      transaction.onerror = () => {
        reject(transaction.error);
      };
    });
  } catch (err) {
    console.error(
      "Failed to save cache:",
      err
    );
    
    return false;
  }
}

async function deleteCachedData(type, id = "") {
  try {
    const db = await openCacheDB();
    
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(
        "data",
        "readwrite"
      );
      
      const store = transaction.objectStore("data");
      
      store.delete(
        getCacheKey(type, id)
      );
      
      transaction.oncomplete = () => {
        resolve(true);
      };
      
      transaction.onerror = () => {
        reject(transaction.error);
      };
    });
  } catch (err) {
    console.error(
      "Failed to delete cache:",
      err
    );
    
    return false;
  }
}


const notificationSound = new Audio(
  "/sounds/notifications.wav"
);

function runOnce(key, caller, fn) {
  if (!CallerGuard[key]) {
    CallerGuard[key] = {};
  }
  
  if (CallerGuard[key][caller]) {
    return;
  }
  
  CallerGuard[key][caller] = true;
  
  fn();
}


async function deleteFixtures() {
  
  const tournament = getCurrentTournament();
  
  if (!tournament) return;
  
  
  const confirmed = await showConfirmModal(
    "Delete all fixtures, results, submissions and screenshots?",
    "Delete",
    "Cancel"
  );
  
  
  if (!confirmed) return;
  
  
  showLoader();
  
  
  try {
    
    await deleteTournamentFixtures(
      tournament.id
    );
    
    
    tournament.matches = [];
    tournament.table = [];
    tournament.prevRanks = {};
    tournament.matchSubmissions = {};
    tournament.records = {};
    
    
    setCurrentTournament(tournament);
    
    
    renderFixtures();
    renderTable([]);
    renderFormView();
    
    
    showActionModal(
      "Fixtures deleted successfully",
      "delete"
    );
    
    
  } catch (err) {
    
    showAlert(err.message);
    
  } finally {
    
    hideLoader();
    
  }
  
}


function clearAllTournaments() {
  try {
    localStorage.removeItem(STORE);
    return true;
  } catch (error) {
    console.error("Error clearing tournaments:", error);
    return false;
  }
}




function getCurrentTournament() {
  return currentTournament;
}



function getTournamentFromMemory(id) {
  return myTournaments.find(
    t => String(t.id) === String(id)
  ) || null;
}


function loadTournamentCompetitionLogo(tournament) {
  const competition = (myCompetitions || []).find(
    item => String(item.id) === String(tournament.competition_id)
  );

  const container = document.querySelector(".competition-identity");
  if (!container) return;

  const existing = container.querySelector(
    "#competitionLogo, .tournament-image-img"
  );

  const placeholder = document.createElement("div");
  placeholder.id = "competitionLogo";

  if (existing) {
    existing.replaceWith(placeholder);
  } else {
    container.appendChild(placeholder);
  }

  if (!competition?.logo_url) return;

  const img = document.createElement("img");

  img.src = competition.logo_url;
  img.alt = competition.name || "Competition";
  img.id = "competitionLogo";
  img.className = "tournament-image-img";

  img.onerror = () => {
    img.replaceWith(placeholder);
  };

  placeholder.replaceWith(img);
}

async function openTournament(
  id,
  suppliedTournament = null,
  options = {}
) {
  showLoader();
    try {
    const tournament =
      suppliedTournament || await getTournament(id);
    
    if (!tournament) {
      throw new Error("Tournament not found.");
    }
    
    if (
      !options.publicView &&
      getCurrentUser()?.role !== "guest"
    ) {
      const rules = await getTournamentRules(id);
      
      if (rules && rules.rules && !rules.accepted) {
        hideLoader();
        
        const agreed = await showTournamentRulesModal(
          rules.rules,
          true
        );
        
        if (!agreed) return;
        
        showLoader();
        await acceptTournamentRules(id);
      }
    }
    
    currentTournament = tournament;
    await renderJoinTournamentBanner(currentTournament);
    renderTournamentPrizeMoney(currentTournament.prize_money);
    
    loadTournamentCompetitionLogo(tournament);
    
    const selector = document.getElementById(
      "competitionTournamentSelector"
    );
    
    if (selector) {
      selector.value = String(tournament.id);
    }
    
    loadSubmissionDeadlineCountdown(tournament);
    startTournamentEvents(id);
    
    const name = tournament.name;
    const season = tournament.season || "";
    
    const titleElement = document.getElementById(
      "competitionTournamentTitle"
    );
    
    const seasonElement = document.getElementById(
      "competitionTournamentSeason"
    );
    
    const statusElement = document.getElementById(
      "competitionSeasonStatus"
    );
    
    const leagueName = document.getElementById("leagueName");
    
    const tableTournamentName = document.getElementById(
      "tableTournamentName"
    );
    
    const tournamentSeason = document.getElementById(
      "tournamentSeason"
    );
    
    if (titleElement) titleElement.textContent = name;
    if (seasonElement) seasonElement.textContent = season;
    
    if (statusElement) {
      const status = (
        tournament.season_status || "upcoming"
      ).toLowerCase();
      
      statusElement.textContent = status;
      statusElement.className = `season-status-badge ${status}`;
    }
    
    if (leagueName) leagueName.textContent = name;
    if (tableTournamentName) tableTournamentName.textContent = name;
    if (tournamentSeason) tournamentSeason.textContent = season;
    
    goToTournamentPage();
    requestAnimationFrame(() => {
  const main = document.querySelector("main");

  if (main) {
    main.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant"
    });
  }
});
    await rebuildTableFromMatches();
    
  } catch (err) {
    console.error("openTournament error:", err);
    showAlert(err.message || "Failed to open tournament.");
    
  } finally {
    hideLoader();
  }
}

async function renderJoinTournamentBanner(tournament) {
  const banner = document.getElementById("joinTournamentBanner");

  if (!banner) return;

  banner.style.display = "none";

  const user = getCurrentUser();
  const userId = user?.uid || user?.id;

  if (
    !tournament ||
    !userId ||
    tournament.registration_status !== "open"
  ) {
    return;
  }

  const isTournamentPlayer = tournament.tournament_players?.some(
    player =>
      String(player.user_id) === String(userId) &&
      player.status === "accepted"
  );

  if (isTournamentPlayer) return;

  try {
    await loadSeasonRegistrationData();

    const hasPaidForSeason = registrations.some(
      registration =>
        String(registration.tournament_id) === String(tournament.id) &&
        registration.payment_status === "paid"
    );

    if (hasPaidForSeason) {
      banner.style.display = "block";
    }
  } catch (error) {
    console.error("Join tournament banner error:", error);
    banner.style.display = "none";
  }
}

function clearPreviousTournamentView() {
  document.getElementById("tableBody").innerHTML = "";
  document.getElementById("fixtureList").innerHTML = "";
}

async function testMyLiveBroadcast(broadcastId) {
  try {
    const response = await fetch(
      `${API}/live/my-session?broadcastId=${encodeURIComponent(broadcastId)}`,
      {
        method: "GET",
        headers: {
          Authorization: getToken()
        }
      }
    );
    
    const result = await response.json();
    
    console.log("[Live Admin Test]", result);
    
    if (!response.ok || !result.success) {
      showAlert(result.message || "Unable to inspect broadcast");
      return;
    }
    
    showAlert(
      `Broadcast found!\nStatus: ${result.broadcast.status}\nPlayer ID: ${result.broadcast.player_user_id}`
    );
  } catch (error) {
    console.error("[Live Admin Test]", error);
    showAlert("Unable to inspect broadcast");
  }
}


async function testLiveBroadcast() {
  console.log("[Live Test] Starting...");
  
  const tournament = getCurrentTournament();
  
  console.log("[Live Test] Current tournament:", tournament);
  
  if (!tournament?.id) {
    showAlert("Select a tournament first");
    return;
  }
  
  let matches;
  
  try {
    console.log("[Live Test] Loading matches...");
    
    matches = await getTournamentMatches(tournament.id);
    
    console.log("[Live Test] Matches returned:", matches);
    console.log("[Live Test] Matches count:", matches?.length);
  } catch (error) {
    console.error("[Live Test] Match loading failed:", error);
    showAlert("Unable to load tournament matches");
    return;
  }
  
  if (!Array.isArray(matches)) {
    console.error("[Live Test] Invalid matches response:", matches);
    showAlert("Unable to load tournament matches");
    return;
  }
  
  const availableMatches = matches.filter(
    match =>
    Number(match.played) === 0 &&
    match.home_team_id &&
    match.away_team_id
  );
  
  console.log(
    "[Live Test] Available unplayed matches:",
    availableMatches.length
  );
  
  if (!availableMatches.length) {
    showAlert("No unplayed matches available for testing");
    return;
  }
  
  const match =
    availableMatches[
      Math.floor(Math.random() * availableMatches.length)
    ];
  
  const teamId = Math.random() < 0.5 ?
    match.home_team_id :
    match.away_team_id;
  
  console.log("[Live Test] Selected match:", match);
  console.log("[Live Test] Selected team:", teamId);
  
  showConfirmModal(
    "Create a test live broadcast using a randomly selected match and player?",
    "Continue",
    "Cancel"
  );
  
  confirmYes = async () => {
    closeConfirmModal();
    showLoader();
    
    const payload = {
      tournamentId: tournament.id,
      matchId: match.id,
      teamId
    };
    
    console.log("[Live Test] Request URL:", `${API}/live/broadcasts`);
    console.log("[Live Test] Request payload:", payload);
    console.log("[Live Test] Token exists:", !!getToken());
    
    try {
      const response = await apiRequest(
        `${API}/live/broadcasts`,
        {
          method: "POST",
          headers: {
            Authorization: getToken(),
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        }
      );
      
      console.log("[Live Test] HTTP response:", response);
      console.log("[Live Test] HTTP status:", response?.status);
      
      if (!response) {
        console.error("[Live Test] API returned null");
        showAlert("Request failed or was cancelled");
        return;
      }
      
      let result;
      
      try {
        result = await response.json();
      } catch (error) {
        console.error("[Live Test] JSON parsing failed:", error);
        showAlert("Invalid response received from server");
        return;
      }
      
      console.log("[Live Test] Parsed API response:", result);
      
      if (!response.ok || !result?.success) {
        console.error("[Live Test] Backend rejected request:", result);
        
        showAlert(
          result?.message ||
          result?.error ||
          "Unable to create test broadcast"
        );
        return;
      }
      
      console.log(
        "[Live Test] Broadcast created:",
        result.broadcast || result
      );
      
      showAlert(
        `Test broadcast created successfully.\nBroadcast ID: ${
          result.broadcast?.id || result.id || "Not returned"
        }`
      );
      
    } catch (error) {
      console.error("[Live Test] Request error:", error);
      console.error("[Live Test] Error message:", error.message);
      
      showAlert("Something went wrong while creating the broadcast");
    } finally {
      hideLoader();
    }
  };
  
  confirmNo = () => {
    console.log("[Live Test] Cancelled by user");
    closeConfirmModal();
  };
}



async function viewTournamentRules() {
  try {
    const result =
      await getTournamentRules(
        currentTournament.id
      );
    
    if (
      !result ||
      !result.rules
    ) {
      showAlert(
        "No tournament rules available."
      );
      return;
    }
    
    await showTournamentRulesModal(
      result.rules,
      false
    );
    
  } catch (err) {
    console.error(
      "viewTournamentRules error:",
      err
    );
    
    showAlert(
      err.message ||
      "Failed to load tournament rules."
    );
  }
}

async function handleSave(tournament, newName, oldName) {
  tournament.matches = tournament.matches || [];
  tournament.groupMatches = tournament.groupMatches || [];
  tournament.knockoutMatches = tournament.knockoutMatches || [];
  tournament.teamLogos = tournament.teamLogos || {};
  tournament.table = tournament.table || [];
  
  const updateMatches = (matches) => {
    if (!Array.isArray(matches)) return;
    
    matches.forEach(match => {
      if (!match) return;
      
      if (match.home === oldName) {
        match.home = newName;
      }
      
      if (match.away === oldName) {
        match.away = newName;
      }
      
      if (
        typeof match.home === "object" &&
        match.home?.name === oldName
      ) {
        match.home.name = newName;
      }
      
      if (
        typeof match.away === "object" &&
        match.away?.name === oldName
      ) {
        match.away.name = newName;
      }
    });
  };
  
  updateMatches(tournament.matches);
  updateMatches(tournament.groupMatches);
  updateMatches(tournament.knockoutMatches);
  
  
  
  tournament.table.forEach(team => {
    if (team?.name === oldName) {
      team.name = newName;
    }
  });
  
  
  
  if (
    oldName !== newName &&
    tournament.teamLogos[oldName]
  ) {
    tournament.teamLogos[newName] =
      tournament.teamLogos[oldName];
    
    delete tournament.teamLogos[oldName];
  }
  
  
  showLoader();
  
  try {
    
    await updateTournament(tournament.id, {
      updates: {
        teams: tournament.teams,
        matches: tournament.matches,
        groupMatches: tournament.groupMatches,
        knockoutMatches: tournament.knockoutMatches,
        teamLogos: tournament.teamLogos,
        table: tournament.table
      }
    });
    
    
    
    const cached = myTournaments.find(
      t => String(t.id) === String(tournament.id)
    );
    
    if (cached) {
      cached.teams = tournament.teams;
      cached.matches = tournament.matches;
      cached.groupMatches = tournament.groupMatches;
      cached.knockoutMatches = tournament.knockoutMatches;
      cached.teamLogos = tournament.teamLogos;
      cached.table = tournament.table;
    }
    
    
    // Refresh UI
    if (typeof renderTeams === "function") {
      
      if (document.getElementById("teamList")) {
        renderTeams("teamList");
      }
      
      if (document.getElementById("cupTeamsContainer")) {
        renderTeams("cupTeamsContainer");
      }
    }
    
    
    if (typeof rebuildTableFromMatches === "function") {
      rebuildTableFromMatches();
    }
    
    if (typeof renderFixtures === "function") {
      renderFixtures();
    }
    
    if (typeof renderFullBracket === "function") {
      renderFullBracket();
    }
    
    if (typeof renderRecords === "function") {
      renderRecords();
    }
    
    
    closeEditModal();
    
    showActionModal(
      "Team updated successfully",
      "success"
    );
    
    
  } catch (err) {
    
    console.error("Team update failed:", err);
    
    showActionModal(
      "Failed to save team changes",
      "delete"
    );
    
  } finally {
    
    hideLoader();
    
  }
}




function setCurrentTournament(tournament) {
  currentTournament = tournament;
}


function updateTableCacheFromPlayers(updatedPlayers) {
  if (
    !Array.isArray(updatedPlayers) ||
    !Array.isArray(tableCache)
  ) {
    return;
  }
  
  updatedPlayers.forEach(player => {
    if (!player || !player.team_id) return;
    
    const tableIndex =
      tableCache.findIndex(
        team =>
        String(team.id) ===
        String(player.team_id)
      );
    
    if (tableIndex === -1) return;
    
    const gf =
      Number(player.gf) || 0;
    
    const ga =
      Number(player.ga) || 0;
    
    tableCache[tableIndex] = {
      ...tableCache[tableIndex],
      id: player.team_id,
      name: player.team_name ||
        player.team?.name ||
        tableCache[tableIndex].name ||
        "",
      logo: player.team_logo ||
        player.team?.logo ||
        tableCache[tableIndex].logo ||
        null,
      played: Number(player.played) || 0,
      wins: Number(player.wins) || 0,
      draws: Number(player.draws) || 0,
      losses: Number(player.losses) || 0,
      gf,
      ga,
      gd: gf - ga,
      pts: Number(player.points) || 0
    };
  });
  
  tableCache.sort((a, b) => {
    if (b.pts !== a.pts) {
      return b.pts - a.pts;
    }
    
    if (b.gd !== a.gd) {
      return b.gd - a.gd;
    }
    
    if (b.gf !== a.gf) {
      return b.gf - a.gf;
    }
    
    return a.name.localeCompare(b.name);
  });
  
  tableCache.forEach((team, index) => {
    team.pos = index + 1;
  });
}


async function approveSubmission() {
  
  if (!currentReviewSubmission) return;
  
  const tournament =
    getCurrentTournament();
  
  showLoader();
  
  try {
    
    const result =
      await reviewMatchSubmission(
        tournament.id,
        currentReviewSubmission.id,
        "approved"
      );
    
    const updatedMatch =
      result.match;
    
    if (updatedMatch) {
      
      const matchIndex =
        fixtures.findIndex(
          match =>
          String(match.id) ===
          String(updatedMatch.id)
        );
      
      if (matchIndex !== -1) {
        
        fixtures[matchIndex] = {
          ...fixtures[matchIndex],
          ...updatedMatch,
          homeGoals: updatedMatch.home_score,
          awayGoals: updatedMatch.away_score,
          played: Number(updatedMatch.played) === 1,
          playedAt: updatedMatch.played_at,
          scheduledAt: updatedMatch.scheduled_at,
          submission_status: "approved"
        };
        
      }
      
    }
    
    tournament.prevRanks =
      result.prevRanks ||
      tournament.prevRanks;
    
    tournament.records =
      result.records ||
      tournament.records;
    
    tournament.matchSubmissions =
      result.matchSubmissions ||
      tournament.matchSubmissions;
    
    if (
      Array.isArray(result.players) &&
      Array.isArray(tournament.tournament_players)
    ) {
      
      result.players.forEach(
        updatedPlayer => {
          
          const playerIndex =
            tournament.tournament_players.findIndex(
              player =>
              String(player.id) ===
              String(updatedPlayer.id)
            );
          
          if (playerIndex !== -1) {
            tournament.tournament_players[
              playerIndex
            ] = updatedPlayer;
          }
          
        }
      );
      
      updateTableCacheFromPlayers(
        result.players
      );
      
      tournament.table =
        tableCache;
      
    }
    
    const cached =
      myTournaments.find(
        t =>
        String(t.id) ===
        String(tournament.id)
      );
    
    if (cached) {
      
      cached.table =
        tableCache;
      
      cached.prevRanks =
        tournament.prevRanks;
      
      cached.records =
        tournament.records;
      
      cached.matchSubmissions =
        tournament.matchSubmissions;
      
      if (
        Array.isArray(
          result.players
        ) &&
        Array.isArray(
          cached.tournament_players
        )
      ) {
        
        result.players.forEach(
          updatedPlayer => {
            
            const playerIndex =
              cached.tournament_players.findIndex(
                player =>
                String(player.id) ===
                String(updatedPlayer.id)
              );
            
            if (playerIndex !== -1) {
              cached.tournament_players[
                playerIndex
              ] = updatedPlayer;
            }
            
          }
        );
        
      }
      
    }
    
    closeReviewModal();
    
      renderFixtures();
      renderTable(
        tableCache
      );
    
    if (
      typeof renderRecords ===
      "function"
    ) {
      renderRecords();
    }
    
    showActionModal(
      "Result Approved",
      "success"
    );
    
  } catch (err) {
    
    showAlert(
      err.message
    );
    
  } finally {
    
    hideLoader();
    
  }
  
}



async function rejectSubmission() {
  
  if (!currentReviewSubmission) return;
  
  const reason =
    document
    .getElementById(
      "reviewModalRejectReason"
    )
    .value
    .trim();
  
  if (!reason) {
    return showAlert(
      "Enter a rejection reason."
    );
  }
  
  const tournament =
    getCurrentTournament();
  
  showLoader();
  
  try {
    
    const result =
      await reviewMatchSubmission(
        tournament.id,
        currentReviewSubmission.id,
        "rejected",
        reason
      );
    
    const matchIndex =
      fixtures.findIndex(
        match =>
        String(match.id) ===
        String(
          currentReviewSubmission.match_id
        )
      );
    
    if (matchIndex !== -1) {
      
      fixtures[matchIndex] = {
        ...fixtures[matchIndex],
        submission_status: "rejected"
      };
      
    }
    
    tournament.matchSubmissions =
      result.matchSubmissions ||
      tournament.matchSubmissions;
    
    const cached =
      myTournaments.find(
        t =>
        String(t.id) ===
        String(tournament.id)
      );
    
    if (cached) {
      cached.matchSubmissions =
        tournament.matchSubmissions;
    }
    
    closeReviewModal();
    
      renderFixtures();
      
  
    if (
      typeof renderRecords ===
      "function"
    ) {
      renderRecords();
    }
    
    showActionModal(
      "Submission Rejected",
      "success"
    );
    
  } catch (err) {
    
    showAlert(
      err.message
    );
    
  } finally {
    
    hideLoader();
    
  }
  
}

async function refreshCurrentTournament() {
  
  const current = getCurrentTournament();
  
  if (!current) return null;
  
  const latest = await getTournament(
    current.id,
    true
  );
  
  setCurrentTournament(latest);
  
  const index = myTournaments.findIndex(
    t => String(t.id) === String(latest.id)
  );
  
  if (index !== -1) {
    myTournaments[index] = latest;
  }
  
  return latest;
}
async function refreshTournamentFromSSE() {
  
  if (tournamentRefreshRunning) {
    tournamentRefreshQueued = true;
    return;
  }
  
  tournamentRefreshRunning = true;
  
  try {
    
    const latest = await refreshCurrentTournament();
    
    if (!latest) return;
    
    renderFixtures();
    renderRecords();
    renderFormView();
    
    if (latest.format === "league") {
      renderTable(latest.table);
    } else {
      renderFullBracket();
    }
    
  } catch (err) {
    
    console.error(
      "Tournament UI refresh error:",
      err
    );
    
  } finally {
    
    tournamentRefreshRunning = false;
    
    if (tournamentRefreshQueued) {
      tournamentRefreshQueued = false;
      refreshTournamentFromSSE();
    }
    
  }
}

let isLoadingCompetitions = false;
async function loadMyCompetitions() {
  isLoadingCompetitions = true;
  renderCompetitionList();
  
  showLoader();
  
  try {
    myCompetitions = await getMyCompetitions();
  } catch (err) {
    console.error(err);
    showAlert(err.message);
  } finally {
    isLoadingCompetitions = false;
    renderCompetitionList();
    hideLoader();
  }
}
function setSelectedCompetition(id) {
  selectedCompetitionId = id;
}

async function addTeam(name, file) {
  showLoader();
  
  try {
    const token =
      getToken();
    
    if (!token) {
      throw new Error(
        "You are not logged in."
      );
    }
    
    const logo =
      await fileToBase64(
        file,
        300
      );
    
    const res =
      await apiRequest(
        `${API}/teams/create`,
        {
          method: "POST",
          headers: {
            Authorization: token,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            name,
            logo
          })
        },
        () =>
        addTeam(
          name,
          file
        )
      );
    
    if (!res) {
      throw new Error(
        "No response from server."
      );
    }
    
    const result =
      await res.json();
    
    if (
      !res.ok ||
      !result.success
    ) {
      throw new Error(
        result.message ||
        "Failed to create team."
      );
    }
    
    showActionModal(
      "✅ Team Created",
      "success"
    );
    
    if (
      typeof loadMyTeams ===
      "function"
    ) {
      await loadMyTeams();
    }
    
    if (
      typeof renderTeams ===
      "function"
    ) {
      await renderTeams();
    }
    
  } catch (err) {
    console.error(
      "[addTeam]",
      err
    );
    
    showAlert(
      err.message ||
      "Failed to create team"
    );
    
  } finally {
    hideLoader();
    closeAddTeam();
  }
}
async function handleAddTeam() {
  const nameInput =
    document.getElementById(
      "teamNameInput"
    );
  
  const logoInput =
    document.getElementById(
      "teamLogoInput"
    );
  
  if (!nameInput || !logoInput) {
    showAlert(
      "Error: Form elements not found"
    );
    return;
  }
  
  const name =
    nameInput.value.trim();
  
  if (!name) {
    showAlert(
      "Enter a team name"
    );
    return;
  }
  
  const file =
    logoInput.files[0];
  
  if (!file) {
    showAlert(
      "Team logo is required"
    );
    return;
  }
  
  if (
    !file.type.startsWith("image/")
  ) {
    showAlert(
      "Please select an image file"
    );
    return;
  }
  
  if (
    file.size >
    500 * 1024
  ) {
    showAlert(
      "Logo size must not exceed 500KB"
    );
    return;
  }
  
  try {
    await addTeam(
      name,
      file
    );
    
    nameInput.value = "";
    
    resetLogoUI();
    
  } catch (err) {
    console.error(
      "[handleAddTeam] Error:",
      err
    );
    
    showAlert(
      err.message ||
      "Something went wrong"
    );
  }
}

async function saveEdit() {
  if (!editingTeamId) {
    showAlert("Something went wrong. Please try again");
    return;
  }
  
  const newName = document.getElementById("editNameInput").value.trim();
  const fileInput = document.getElementById("editLogoInput");
  
  try {
    const profile = await getUserProfile();
    
    const teams = Array.isArray(profile?.teams) ?
      profile.teams : [];
    
    const teamIndex = teams.findIndex(
      team => String(team.id) === String(editingTeamId)
    );
    
    if (teamIndex === -1) {
      showAlert("Team not found");
      return;
    }
    
    const team = teams[teamIndex];
    
    if (!newName) {
      showAlert("Team name cannot be empty");
      return;
    }
    
    const duplicate = teams.some(
      t =>
      String(t.id) !== String(team.id) &&
      String(t.name || "").trim().toLowerCase() === newName.toLowerCase()
    );
    
    if (duplicate) {
      showAlert("A team with this name already exists");
      return;
    }
    
    let logo;
    
    if (fileInput?.files?.length) {
      const file = fileInput.files[0];
      
      if (!file.type.startsWith("image/")) {
        showAlert("Please select an image file");
        return;
      }
      
      logo = await fileToBase64(file, 300);
    }
    
    showLoader();
    
    const token = getToken();
    
    if (!token) {
      throw new Error("You are not logged in.");
    }
    
    const updates = {
      name: newName
    };
    
    if (logo !== undefined) {
      updates.logo = logo;
    }
    
    const res = await apiRequest(
      `${API}/teams/${encodeURIComponent(team.id)}`,
      {
        method: "PATCH",
        headers: {
          Authorization: token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(updates)
      },
      saveEdit
    );
    
    if (!res) {
      throw new Error("No response from server.");
    }
    
    const result = await res.json();
    
    if (!res.ok || !result.success) {
      throw new Error(
        result.message || "Failed to update team."
      );
    }
    
    const updatedTeam = result.team;
    
    if (!updatedTeam) {
      throw new Error(
        "Team updated but no team data was returned."
      );
    }
    
    teams[teamIndex] = updatedTeam;
    profile.teams = teams;
    
    await saveCachedData("profile", "", profile);
    
    closeEditModal();
    
    if (typeof renderUserProfile === "function") {
      renderUserProfile(profile);
    }
    
    showActionModal("✅ Team updated", "success");
    
  } catch (err) {
    console.error("[saveEdit]", err);
    
    showAlert(
      err.message || "Failed to update team"
    );
  } finally {
    hideLoader();
  }
}

async function handleDeleteAccount() {
  console.log("Delete clicked");
  const password =
    document.getElementById("deletePasswordInput")
    .value.trim();
  
  const managementCode =
    document.getElementById("managementCodeInput")
    .value.trim();
  
  
  const isManagement =
    document.querySelector(
      ".management-delete-section"
    )?.style.display === "block";
  
  
  if (!password && !isManagement) {
    return showAlert("Enter your password.");
  }
  
  
  if (isManagement && !managementCode) {
    return showAlert("Enter management access code.");
  }
  
  
  const confirmed = confirm(
    "Are you sure you want to delete this account?"
  );
  
  
  if (!confirmed) return;
  
  
  showLoader();
  
  
  try {
    
    if (isManagement) {
      
      const uid = prompt(
        "Enter user ID to delete:"
      );
      
      
      if (!uid) {
        hideLoader();
        return;
      }
      
      
      await managerDeleteUser(
        uid,
        managementCode
      );
      
      
    } else {
      
      
      await deleteMyAccount(
        password
      );
      
      
      localStorage.removeItem("token");
      
    }
    
    
    closeDeleteAccountModal();
    
    
    showActionModal(
      "Account deleted successfully",
      "success"
    );
    
    
    setTimeout(() => {
      location.reload();
    }, 1500);
    
    
  } catch (err) {
    
    console.error(
      "[DELETE ACCOUNT]",
      err
    );
    
    showAlert(
      err.message || "Failed to delete account."
    );
    
    
  } finally {
    
    hideLoader();
    
  }
  
}

async function handleDeleteAccount() {
  
  const password =
    document.getElementById("deletePasswordInput")
    ?.value.trim();
  
  const managementCode =
    document.getElementById("managementCodeInput")
    ?.value.trim();
  
  
  const managementSection =
    document.querySelector(".management-delete-section");
  
  
  const isManagement =
    managementSection &&
    getComputedStyle(managementSection).display !== "none";
  
  
  if (!isManagement && !password) {
    return showAlert("Enter your password.");
  }
  
  
  if (isManagement && !managementCode) {
    return showAlert("Enter management access code.");
  }
  
  
  // Close delete modal before confirmation
  closeDeleteAccountModal();
  
  
  const confirmed = await showConfirmModal(
    "Are you sure you want to delete this account? This action cannot be undone.",
    "Delete",
    "Cancel"
  );
  
  
  if (!confirmed) {
    return;
  }
  
  
  showLoader();
  
  
  try {
    
    if (isManagement) {
      
      const uid = prompt(
        "Enter user ID to delete:"
      );
      
      
      if (!uid) {
        return;
      }
      
      
      await managerDeleteUser(
        uid,
        managementCode
      );
      
      
    } else {
      
      
      await deleteMyAccount(
        password
      );
      
      
      localStorage.removeItem("token");
      
    }
    
    
    showActionModal(
      "Account deleted successfully",
      "success"
    );
    
    
    setTimeout(() => {
      location.reload();
    }, 1500);
    
    
  } catch (err) {
    
    console.error(
      "[DELETE ACCOUNT ERROR]",
      err
    );
    
    
    showAlert(
      err.message || "Failed to delete account."
    );
    
    
  } finally {
    
    hideLoader();
    
  }
  
}

async function removeCompetition(id) {
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/competitions/${id}`,
    {
      method: "DELETE",
      headers: {
        Authorization: token
      }
    },
    () => removeCompetition(id)
  );
  
  if (!res) return null;
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(result.message || "Failed to delete competition.");
  }
  
  return result;
}

async function loadPublicTournaments() {
  try {
    const tournaments = await getPublicTournaments();
    
    publicTournaments = tournaments || [];
    
    renderTournamentList(
      "publicTournaments",
      publicTournaments
    );
    
  } catch (err) {
    showAlert(err.message || "Failed to load public tournaments");
  }
}

function populateCompetitionTournamentSelector(selectedId) {
  const selector = document.getElementById("competitionTournamentSelector");
  
  if (!selector) return;
  
  selector.innerHTML = "";
  
  const sortedTournaments = [...myTournaments].sort((a, b) => {
    const dateA = new Date(a.created_at || a.createdAt || 0).getTime();
    const dateB = new Date(b.created_at || b.createdAt || 0).getTime();
    
    return dateB - dateA;
  });
  
  sortedTournaments.forEach(tournament => {
    const option = document.createElement("option");
    
    option.value = tournament.id;
    option.textContent = tournament.season || "Season";
    option.selected = String(tournament.id) === String(selectedId);
    
    selector.appendChild(option);
  });
  
  selector.onchange = async function() {
    if (this.value) {
      await openTournament(this.value);
    }
  };
}

async function openCompetition(id) {
  try {
    pageOrigin = "MyComp";
    clearPreviousTournamentView();
    setSelectedCompetition(id);
    
    currentCompetition = myCompetitions.find(
      c => String(c.id) === String(id)
    );
    
    if (!currentCompetition) {
      throw new Error("Competition not found.");
    }
    
    myTournaments = await getMyTournaments(id) || [];
    
    if (!myTournaments.length) {
      if (APP_MODE === "admin") {
        const confirmed = await showConfirmModal(
          "This competition has no tournaments yet. Would you like to create one?",
          "Yes, Create",
          "No"
        );
        
        if (confirmed) {
          openCreateTournament();
        }
      } else {
        showAlert("No tournaments available in this competition yet.");
      }
      
      return;
    }
    
    const sortedTournaments = [...myTournaments].sort((a, b) => {
      const dateA = new Date(a.created_at || a.createdAt || 0).getTime();
      const dateB = new Date(b.created_at || b.createdAt || 0).getTime();
      
      return dateB - dateA;
    });
    
    const latestTournament = sortedTournaments[0];
    
    populateCompetitionTournamentSelector(latestTournament.id);
    
    await openTournament(latestTournament.id);
    
  } catch (err) {
    console.error("[openCompetition]", err);
    showAlert(err.message || "Failed to open competition.");
  }
}
async function loadMyTournaments() {
  try {
    const tournaments = await getMyTournaments();
    myTournaments = tournaments || [];
    
    return myTournaments;
  } catch (err) {
    console.error("[loadMyTournaments]", err);
    if (typeof showAlert === "function") {
      showAlert(err.message || "Failed to load tournaments");
    }
    return [];
  }
}
function openEditTournament() {
  const tournament = getCurrentTournament();
  
  if (!tournament) {
    showAlert("Tournament not found.");
    return;
  }
  
  editTournament(tournament.id);
}
function editTournament(tournamentId) {
  const tournament = myTournaments.find(
    t => String(t.id) === String(tournamentId)
  );
  
  if (!tournament) {
    showAlert("Tournament not found.");
    return;
  }
  
  window.editingTournamentId = tournament.id;
  
  const modal = document.getElementById("createTour");
  const title = document.getElementById("tournamentModalTitle");
  const submitBtn = document.getElementById("tournamentModalSubmitBtn");
  
  const nameInput = document.getElementById("tournamentNameInput");
  const formatInput = document.getElementById("tournamentFormatInput");
  const seasonInput = document.getElementById("seasonInput");
  const seasonStatusInput = document.getElementById("seasonStatusInput");
  const startDateInput = document.getElementById("tournamentStartDate");
  const endDateInput = document.getElementById("tournamentEndDate");
  const imageInput = document.getElementById("tournamentImageInput");
  const imagePreview = document.getElementById("tournamentImagePreview");
  
  if (title) {
    title.textContent = "Edit Tournament";
  }
  
  if (submitBtn) {
    submitBtn.textContent = "Save Changes";
    submitBtn.onclick = saveInlineEdit;
  }
  
  if (nameInput) {
    nameInput.value = tournament.name || "";
  }
  
  if (formatInput) {
    formatInput.value = tournament.format || "league";
  }
  
  if (seasonInput) {
    seasonInput.value = tournament.season || "";
  }
  
  if (seasonStatusInput) {
    seasonStatusInput.value =
      tournament.season_status || "upcoming";
  }
  
  if (startDateInput) {
    startDateInput.value = tournament.startDate || "";
  }
  
  if (endDateInput) {
    endDateInput.value = tournament.endDate || "";
  }
  
  if (imageInput) {
    imageInput.value = "";
  }
  
  const rawImage =
    tournament.tournamentImage ||
    tournament.logo;
  
  const imageUrl =
    typeof rawImage === "object" && rawImage !== null ?
    (
      rawImage.url ||
      rawImage.src ||
      rawImage.href ||
      ""
    ) :
    rawImage;
  
  if (imagePreview) {
    imagePreview.src =
      imageUrl || "images/default-tournament.png";
  }
  
  const selectedDays = tournament.matchDays || [];
  
  document
    .querySelectorAll("#matchDaysSelector input[type='checkbox']")
    .forEach(checkbox => {
      checkbox.checked = selectedDays.some(
        day => String(day) === String(checkbox.value)
      );
    });
  
 let prizeMoney =
  tournament.prize_money ||
  tournament.prizeMoney ||
  null;

if (typeof prizeMoney === "string") {
  try {
    prizeMoney = JSON.parse(prizeMoney || "null");
  } catch {
    prizeMoney = null;
  }
}

setTournamentPrizeSettings(prizeMoney || {});


  if (modal) {
    modal.style.display = "block";
  }
}

async function saveInlineEdit(e) {
  if (e) {
    e.stopPropagation();
  }
  
  const id = window.editingTournamentId;
  
  if (!id) return;
  
  const nameInput =
    document.getElementById("tournamentNameInput");
  
  const formatInput =
    document.getElementById("tournamentFormatInput");
  
  const seasonInput =
    document.getElementById("seasonInput");
  
  const seasonStatusInput =
    document.getElementById("seasonStatusInput");
  
  const startDateInput =
    document.getElementById("tournamentStartDate");
  
  const endDateInput =
    document.getElementById("tournamentEndDate");
  
  const imageInput =
    document.getElementById("tournamentImageInput");
  
  const name = nameInput.value.trim();
  
  if (!name) {
    showAlert("Tournament name cannot be empty");
    return;
  }
  
  const matchDays = Array.from(
    document.querySelectorAll(
      "#matchDaysSelector input[type='checkbox']:checked"
    )
  ).map(input => Number(input.value));
  
  showLoader();
  
  try {
    
    let tournamentImage = null;
    
    if (
      imageInput &&
      imageInput.files &&
      imageInput.files.length > 0
    ) {
      tournamentImage =
        await fileToBase64(
          imageInput.files[0],
          1200
        );
    }
    
    const changes = {
  name,
  format: formatInput.value,
  season: seasonInput.value.trim(),
  seasonStatus: seasonStatusInput.value,
  startDate: startDateInput.value,
  endDate: endDateInput.value,
  matchDays,
  prize_money: getTournamentPrizeSettings()
};    
    if (tournamentImage) {
      changes.tournamentImage =
        tournamentImage;
    }
    
    const updatedTournament =
      await updateTournamentDetails(
        id,
        changes
      );
    
    const tournament =
      myTournaments.find(
        t => String(t.id) === String(id)
      );
    
    if (tournament) {
      Object.assign(
        tournament,
        updatedTournament
      );
    }
    
    if (
      currentTournament &&
      String(currentTournament.id) === String(id)
    ) {
      Object.assign(
        currentTournament,
        updatedTournament
      );
    }
    
    window.editingTournamentId = null;
    
    document.getElementById(
      "createTour"
    ).style.display = "none";
    
    document.getElementById(
        "tournamentModalTitle"
      ).textContent =
      "Create New Tournament";
    
    document.getElementById(
      "tournamentModalSubmitBtn"
    ).textContent = "Create";
    
    document.getElementById(
      "tournamentModalSubmitBtn"
    ).onclick = tournamentCreator;
    
    if (imageInput) {
      imageInput.value = "";
    }
    
    document.getElementById(
        "tournamentImagePreview"
      ).src =
      "images/default-tournament.png";
    
    renderTournamentList();
    
    showActionModal(
      "Tournament Updated",
      "success"
    );
    
  } catch (err) {
    
    console.error(
      "[saveInlineEdit]",
      err
    );
    
    showAlert(
      err.message ||
      "Failed to update tournament"
    );
    
  } finally {
    
    hideLoader();
    
  }
}

function togglePrizeMoneyFields() {
  const enabled =
    document.getElementById("prizeMoneyEnabled")?.checked;

  const fields =
    document.getElementById("prizeMoneyFields");

  if (fields) {
    fields.style.display = enabled ? "block" : "none";
  }
}

function getTournamentPrizeSettings() {
  return {
    enabled:
      document.getElementById("prizeMoneyEnabled").checked,
    currency:
      document.getElementById("prizeCurrency").value,
    positions: {
      1: Number(document.getElementById("prizeFirst").value || 0),
      2: Number(document.getElementById("prizeSecond").value || 0),
      3: Number(document.getElementById("prizeThird").value || 0),
      4: Number(document.getElementById("prizeFourth").value || 0)
    }
  };
}

function setTournamentPrizeSettings(prizes = {}) {
  const enabledInput =
    document.getElementById("prizeMoneyEnabled");

  const currencyInput =
    document.getElementById("prizeCurrency");

  if (enabledInput) {
    enabledInput.checked = prizes.enabled === true;
  }

  if (currencyInput) {
    currencyInput.value = prizes.currency || "NGN";
  }

  document.getElementById("prizeFirst").value =
    prizes.positions?.[1] ?? "";

  document.getElementById("prizeSecond").value =
    prizes.positions?.[2] ?? "";

  document.getElementById("prizeThird").value =
    prizes.positions?.[3] ?? "";

  document.getElementById("prizeFourth").value =
    prizes.positions?.[4] ?? "";

  togglePrizeMoneyFields();
}

function renderTournamentPrizeMoney(prizeMoney) {
  const container =
    document.getElementById("tournamentPrizeMoney");

  if (!container) return;

  if (typeof prizeMoney === "string") {
    try {
      prizeMoney = JSON.parse(prizeMoney);
    } catch {
      prizeMoney = null;
    }
  }

  const positions = prizeMoney?.positions || {};
  const enabled = prizeMoney?.enabled === true;
  const currency = prizeMoney?.currency || "NGN";

  const currencySymbols = {
    NGN: "₦",
    USD: "$",
    GBP: "£",
    EUR: "€"
  };

  const symbol =
    currencySymbols[currency] || `${currency} `;

  const prizes = [
    {
      position: 1,
      id: "prizeDisplayFirst"
    },
    {
      position: 2,
      id: "prizeDisplaySecond"
    },
    {
      position: 3,
      id: "prizeDisplayThird"
    },
    {
      position: 4,
      id: "prizeDisplayFourth"
    }
  ];

  let hasPrize = false;

  prizes.forEach(prize => {
    const amount =
      Number(positions[prize.position] || 0);

    const element =
      document.getElementById(prize.id);

    if (!element) return;

    const card =
      element.closest(".prize-position");

    if (enabled && Number.isFinite(amount) && amount > 0) {
      hasPrize = true;

      element.textContent =
        symbol + amount.toLocaleString();

      if (card) {
        card.style.display = "";
      }
    } else {
      if (card) {
        card.style.display = "none";
      }
    }
  });

  container.style.display =
    enabled && hasPrize ? "block" : "none";
}
document.getElementById("prizeMoneyEnabled")?.addEventListener(
  "change",
  togglePrizeMoneyFields
);


async function tournamentCreator() {
  const input = document.getElementById("tournamentNameInput");
  const formatInput = document.getElementById("tournamentFormatInput");
  const startDateInput = document.getElementById("tournamentStartDate");
  const endDateInput = document.getElementById("tournamentEndDate");
  const imageInput = document.getElementById("tournamentImageInput");
  const seasonInput = document.getElementById("seasonInput");
  const seasonStatusInput = document.getElementById("seasonStatusInput");
  
  const name = input.value.trim();
  const format = formatInput.value;
  const startDate = startDateInput.value;
  const endDate = endDateInput.value;
  const season = seasonInput.value.trim();
  const seasonStatus = seasonStatusInput.value;
  const competitionId = selectedCompetitionId;
  
  const matchDays = getSelectedMatchDays();
  
  
  if (!name) {
    showAlert("Enter tournament name");
    return;
  }
  
  
  if (!competitionId) {
    showAlert("Select a competition");
    return;
  }
  
  
  if (!season) {
    showAlert("Enter season");
    return;
  }
  
  
  if (!["upcoming","scheduled", "active", "completed"].includes(seasonStatus)) {
    showAlert("Invalid season status");
    return;
  }
  
  
  if (!startDate || !endDate) {
    showAlert("Select start and end dates");
    return;
  }
  
  
  if (new Date(startDate) > new Date(endDate)) {
    showAlert("Start date must be before end date");
    return;
  }
  
  
  if (!matchDays.length) {
    showAlert("Select at least one match day");
    return;
  }
  
  
  matchDays.sort((a, b) => a - b);
  
  
  showLoader();
  
  
  try {
    
    let tournamentImage = null;
    
    
    if (imageInput.files.length > 0) {
  tournamentImage = await fileToBase64(
    imageInput.files[0],
    1200,
    false
  );
}    
    
    
    const result = await createTournament({
      name,
      format,
      startDate,
      endDate,
      matchDays,
      tournamentImage,
      competition_id: competitionId,
      season,
      season_status: seasonStatus
    });
    
    
    if (!result.success) {
      
      throw new Error(
        result.message || "Failed to create tournament."
      );
      
    }
    
    
    
    myTournaments.unshift(result.tournament);
    
    
    
    input.value = "";
    
    formatInput.selectedIndex = 0;
    
    startDateInput.value = "";
    
    endDateInput.value = "";
    
    seasonInput.value = "";
    
    seasonStatusInput.selectedIndex = 0;
    
    imageInput.value = "";
    
    
    
    document.getElementById(
      "tournamentImagePreview"
    ).src = "images/default-tournament.png";
    
    
    
    document
      .querySelectorAll(
        '#matchDaysSelector input[type="checkbox"]'
      )
      .forEach(cb => cb.checked = false);
    
    
    
    hideCreateTournament();
    
    showAlert("Tournament season created successfully!");
    
    renderTournamentList(myTournaments);
    
    
  } catch (err) {
    
    showAlert(err.message);
    
    
  } finally {
    
    hideLoader();
    
  }
}

function openLeagueRecorder(match) {
  if (!match) return;
  
  currentMatch = match;
  
  const homeTeam =
    match.home_team_name ||
    match.home_name ||
    match.home ||
    "Home Team";
  
  const awayTeam =
    match.away_team_name ||
    match.away_name ||
    match.away ||
    "Away Team";
  
  document.getElementById("homeTeam").textContent =
    homeTeam;
  
  document.getElementById("awayTeam").textContent =
    awayTeam;
  
  document.getElementById("homeGoals").value =
    match.played ?
    Number(match.home_score ?? 0) :
    "";
  
  document.getElementById("awayGoals").value =
    match.played ?
    Number(match.away_score ?? 0) :
    "";
  
  if (APP_MODE === "admin") {
    setupAdminResultModal();
  } else {
    setupPlayerResultModal();
    
    const screenshot =
      document.getElementById("matchScreenshot");
    
    if (screenshot) {
      screenshot.value = "";
    }
  }
  
  document.getElementById(
    "resultRecord"
  ).style.display = "block";
  
  activeInput = "homeGoals";
  
  const homeInput =
    document.getElementById("homeGoals");
  
  const awayInput =
    document.getElementById("awayGoals");
  
  homeInput.classList.add("active");
  awayInput.classList.remove("active");
  
  homeInput.focus();
  
  document.getElementById(
    "numpad"
  ).classList.remove("hidden");
}

async function handleSetScore() {
  if (!currentMatch) {
    closeResultRecord();
    return;
  }
  
  const hg =
    parseInt(
      document.getElementById("homeGoals").value,
      10
    );
  
  const ag =
    parseInt(
      document.getElementById("awayGoals").value,
      10
    );
  
  if (
    !currentMatch.home_team_id ||
    !currentMatch.away_team_id ||
    !Number.isInteger(hg) ||
    !Number.isInteger(ag) ||
    hg < 0 ||
    ag < 0
  ) {
    showAlert(
      "Invalid Team or Score input"
    );
    return;
  }
  
  const tournament =
    getCurrentTournament();
  
  if (!tournament) {
    showAlert(
      "Tournament not found."
    );
    return;
  }
  
  await setMatchResult(
    currentMatch,
    hg,
    ag
  );
}

async function setMatchResult(
  match,
  hg,
  ag
) {
  const tournament =
    getCurrentTournament();
  
  if (!tournament || !match) {
    return;
  }
  
  const homeGoals =
    Number(hg);
  
  const awayGoals =
    Number(ag);
  
  if (
    !Number.isInteger(homeGoals) ||
    !Number.isInteger(awayGoals) ||
    homeGoals < 0 ||
    awayGoals < 0
  ) {
    showAlert(
      "Invalid Team or Score input"
    );
    return;
  }
  
  if (
    !match.id ||
    !match.home_team_id ||
    !match.away_team_id
  ) {
    showAlert(
      "This match is missing team information."
    );
    return;
  }
  
  showLoader();
  
  try {
    const response =
      await apiRequest(
        `${API}/tournaments/${encodeURIComponent(
          tournament.id
        )}/matches/${encodeURIComponent(
          match.id
        )}/result`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`
          },
          body: JSON.stringify({
            home_score: homeGoals,
            away_score: awayGoals
          })
        },
        () =>
        setMatchResult(
          match,
          hg,
          ag
        )
      );
    
    if (!response) {
      throw new Error(
        "No response from server."
      );
    }
    
    const data =
      await response.json();
    
    if (
      !response.ok ||
      !data.success
    ) {
      throw new Error(
        data.message ||
        "Failed to save match result."
      );
    }
    
    const updatedMatch =
      data.match;
    
    const updatedPlayers =
      Array.isArray(data.players) ?
      data.players : [];
    
    if (updatedMatch) {
      const replaceMatch = array => {
        if (!Array.isArray(array)) {
          return;
        }
        
        const index =
          array.findIndex(
            item =>
            String(item.id) ===
            String(updatedMatch.id)
          );
        
        if (index !== -1) {
          array[index] =
            updatedMatch;
        }
      };
      
      replaceMatch(
        tournament.matches
      );
      
      replaceMatch(
        tournament.groupMatches
      );
      
      replaceMatch(
        tournament.knockoutMatches
      );
      
      replaceMatch(
        tournament.thirdPlaceMatch
      );
      
      const fixtureIndex =
        fixtures.findIndex(
          item =>
          String(item.id) ===
          String(updatedMatch.id)
        );
      
      if (fixtureIndex !== -1) {
        fixtures[fixtureIndex] = {
          ...fixtures[fixtureIndex],
          ...updatedMatch,
          homeGoals: updatedMatch.home_score,
          awayGoals: updatedMatch.away_score,
          played: Number(
            updatedMatch.played
          ) === 1,
          playedAt: updatedMatch.played_at,
          scheduledAt: updatedMatch.scheduled_at
        };
      }
    }
    
    if (
      Array.isArray(
        tournament.tournament_players
      )
    ) {
      for (
        const player of updatedPlayers
      ) {
        const index =
          tournament.tournament_players.findIndex(
            item =>
            String(item.id) ===
            String(player.id)
          );
        
        if (index !== -1) {
          tournament.tournament_players[
            index
          ] = player;
        }
      }
    }
    
    const cached =
      myTournaments.find(
        item =>
        String(item.id) ===
        String(tournament.id)
      );
    
    if (cached) {
      if (
        Array.isArray(
          tournament.matches
        )
      ) {
        cached.matches =
          tournament.matches;
      }
      
      if (
        Array.isArray(
          tournament.groupMatches
        )
      ) {
        cached.groupMatches =
          tournament.groupMatches;
      }
      
      if (
        Array.isArray(
          tournament.knockoutMatches
        )
      ) {
        cached.knockoutMatches =
          tournament.knockoutMatches;
      }
      
      if (
        Array.isArray(
          tournament.tournament_players
        )
      ) {
        cached.tournament_players =
          tournament.tournament_players;
      }
    }
    
    tableCache = null;
    cachedTournamentId = null;
    
    fixturesLoaded = false;
    fixturesTournamentId = null;
    fixtures = [];
    
    const table =
      buildTableFromTournamentPlayers(
        tournament
      );
    
    tournament.table =
      table;
    
    if (cached) {
      cached.table =
        table;
    }
    
    await loadTournamentFixtures(
      tournament.id
    );
    
  
      renderFixtures();
      renderTable(table);
    
    
    if (
      typeof renderRecords ===
      "function"
    ) {
      renderRecords();
    }
    
    closeResultRecord();
    
    showActionModal(
      "Result Saved",
      "success"
    );
    
    return data;
    
  } catch (error) {
    console.error(
      "Error saving match result:",
      error
    );
    
    showAlert(
      error.message ||
      "Failed to save match result."
    );
    
  } finally {
    hideLoader();
  }
}

function getStableMatchOrder(matches) {
  return [...matches]
    .filter(m => m.played)
    .sort((a, b) => (a.playedAt || 0) - (b.playedAt || 0));
}

function updateStreaks(tournament) {
  if (!tournament?.matches) return;
  
  const ordered = getStableMatchOrder(tournament.matches);
  const streaks = {};
  
  ordered.forEach(m => {
    [m.home, m.away].forEach(team => {
      if (!streaks[team]) {
        streaks[team] = { current: 0, best: 0 };
      }
    });
    
    const homeUnbeaten = m.homeGoals >= m.awayGoals;
    const awayUnbeaten = m.awayGoals >= m.homeGoals;
    
    streaks[m.home].current = homeUnbeaten ? streaks[m.home].current + 1 : 0;
    streaks[m.away].current = awayUnbeaten ? streaks[m.away].current + 1 : 0;
    
    streaks[m.home].best = Math.max(streaks[m.home].best, streaks[m.home].current);
    streaks[m.away].best = Math.max(streaks[m.away].best, streaks[m.away].current);
  });
  
  tournament.streaks = Object.entries(streaks).map(([team, data]) => ({
    team,
    current: data.current,
    best: data.best
  }));
}


async function backfillPlayedAtOnce(tournament) {
  if (!tournament) return;
  
  if (!Array.isArray(tournament.matches)) {
    tournament.matches = [];
  }
  
  if (tournament.backfillDone) return;
  
  const now = Date.now();
  let time = now - tournament.matches.length * 1000;
  
  tournament.matches.forEach(match => {
    if (match.played && !match.playedAt) {
      match.playedAt = time;
      time += 1000;
    }
  });
  
  tournament.backfillDone = true;
  
  await updateTournament(tournament.id, {
    updates: {
      matches: tournament.matches,
      backfillDone: true
    }
  });
  
  const cached = myTournaments.find(
    t => String(t.id) === String(tournament.id)
  );
  
  if (cached) {
    cached.matches = tournament.matches;
    cached.backfillDone = true;
  }
  
  console.log("Backfill ran once for", tournament.name);
}

function getPlayedMatches(matches = []) {
  return matches
    .filter(m =>
      m.played === true &&
      typeof m.playedAt === "number" &&
      typeof m.homeGoals === "number" &&
      typeof m.awayGoals === "number"
    )
    .sort((a, b) => a.playedAt - b.playedAt);
}



function resetMatchPlayedAt(tournament, homeTeam, awayTeam, newDate) {
  const match = tournament?.matches?.find(
    m => m.home === homeTeam && m.away === awayTeam
  );
  
  if (!match) {
    showAlert('Match not found');
    return false;
  }
  
  match.playedAt = newDate ? new Date(newDate).getTime() : Date.now();
  
  updateTournament(tournament);
  rebuildTableFromMatches();
  updateStreaks(tournament);
  renderFixtures();
  renderTable?.(tournament.table);
  
  showAlert(`Date updated for ${homeTeam} vs ${awayTeam}`);
  return true;
}


function openDateResetModal(homeTeam = '', awayTeam = '') {
  const modal = document.getElementById('dateResetModal');
  if (!modal) {
    showAlert('Modal not found');
    return;
  }
  
  
  document.getElementById('dateResetHome').value = homeTeam || '';
  document.getElementById('dateResetAway').value = awayTeam || '';
  document.getElementById('dateResetDate').value = '';
  
  modal.style.display = 'block';
}

function handleDateReset() {
  const tournament = getCurrentTournament();
  if (!tournament) {
    showAlert('No tournament loaded');
    return;
  }
  
  let homeTeam = document.getElementById('dateResetHome').value.trim();
  let awayTeam = document.getElementById('dateResetAway').value.trim();
  const dateInput = document.getElementById('dateResetDate').value;
  
  
  
  if (!homeTeam || !awayTeam) {
    if (!tournament.matches) {
      showAlert('No matches in tournament');
      return;
    }
    
    homeTeam = prompt('Enter Home Team name:');
    if (!homeTeam) return;
    
    awayTeam = prompt('Enter Away Team name:');
    if (!awayTeam) return;
    
    
    document.getElementById('dateResetHome').value = homeTeam.trim();
    document.getElementById('dateResetAway').value = awayTeam.trim();
  }
  
  
  const matchExists = tournament.matches.some(m =>
    m.home.toLowerCase() === homeTeam.toLowerCase() &&
    m.away.toLowerCase() === awayTeam.toLowerCase()
  );
  
  if (!matchExists) {
    showAlert(`Match not found: ${homeTeam} vs ${awayTeam}`);
    return;
  }
  
  const newDate = dateInput ? dateInput : null;
  const success = resetMatchPlayedAt(tournament, homeTeam, awayTeam, newDate);
  
  if (success) {
    closeDateResetModal();
    if (typeof renderFixtures === 'function') renderFixtures();
    showAlert('Match date updated');
  }
}

function getSelectedMatchDays() {
  const checkboxes = document.querySelectorAll(
    '#matchDaysSelector input[type="checkbox"]:checked'
  );
  
  return Array.from(checkboxes).map(cb => Number(cb.value));
}

function getMatchDates(startDate, endDate, matchDays) {
  const dates = [];
  
  let current = new Date(startDate);
  const end = new Date(endDate);
  
  if (isNaN(current) || isNaN(end)) {
    return [];
  }
  
  while (current <= end) {
    if (matchDays.includes(current.getDay())) {
      dates.push(new Date(current));
    }
    current.setDate(current.getDate() + 1);
  }
  
  return dates;
}


function assignRoundDatesSmart(matches, tournament) {
  let matchDays = tournament.matchDays;
  const startDate = tournament.startDate;
  const endDate = tournament.endDate;
  
  if (!matchDays || matchDays.length === 0) {
    showAlert("No valid match days selected");
    return matches;
  }
  
  const matchDates = getMatchDates(startDate, endDate, matchDays);
  const totalRounds = Math.max(...matches.map(m => m.round));
  
  if (matchDates.length === 0) {
    showAlert("No valid match days selected");
    return matches;
  }
  
  let warning = false;
  
  const schedule = matchDates.map(date => ({
    date,
    rounds: []
  }));
  
  let round = 1;
  
  
  const extraRounds = totalRounds - matchDates.length;
  
  
  const indices = [...Array(schedule.length).keys()];
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  
  const doubleRoundDays = new Set(indices.slice(0, Math.max(0, extraRounds)));
  
  for (let i = 0; i < schedule.length && round <= totalRounds; i++) {
    schedule[i].rounds.push(round);
    round++;
    
    if (doubleRoundDays.has(i) && round <= totalRounds) {
      schedule[i].rounds.push(round);
      round++;
      warning = true;
    }
  }
  
  const roundToDateMap = {};
  
  schedule.forEach(slot => {
    slot.rounds.forEach(r => {
      roundToDateMap[r] = slot.date;
    });
  });
  
  const updatedMatches = matches.map(match => {
    const date = roundToDateMap[match.round];
    
    return {
      ...match,
      scheduledAt: date ? date.toISOString() : null,
      playedAt: null
    };
  });
  
  if (warning) {
    showAlert(
      "⚠ Schedule adjusted: some days have two consecutive rounds due to limited match days."
    );
  }
  
  return updatedMatches;
}

function assignKnockoutDates(matches, tournament) {
  if (!matches?.length) return matches;
  
  const matchDays = tournament.matchDays;
  const startDate = tournament.startDate;
  
  if (!matchDays?.length) {
    showAlert("No valid match days selected");
    return matches;
  }
  
  let knockStart = new Date(startDate);
  const groupsEnabled = tournament.settings?.enableGroups;
  
  if (groupsEnabled && tournament.groupMatches?.length) {
    const lastGroupDate = tournament.groupMatches.reduce((max, m) => {
      const d = m.scheduledAt ? new Date(m.scheduledAt) : null;
      return d && d > max ? d : max;
    }, new Date(0));
    
    if (lastGroupDate.getTime() > 0) {
      knockStart = new Date(lastGroupDate);
      knockStart.setDate(knockStart.getDate() + 1);
    }
  }
  
  const farFuture = new Date(knockStart);
  farFuture.setFullYear(farFuture.getFullYear() + 1);
  
  const matchDates = getMatchDates(knockStart, farFuture, matchDays);
  const totalRounds = Math.max(...matches.map(m => m.roundIndex));
  
  if (matchDates.length === 0) {
    showAlert("No valid match days selected");
    return matches;
  }
  
  const schedule = matchDates.map(date => ({ date, rounds: [] }));
  
  let round = 1;
  let warning = false;
  
  for (let i = 0; i < schedule.length && round <= totalRounds; i++) {
    schedule[i].rounds.push(round);
    round++;
  }
  
  if (round <= totalRounds) {
    let lastDate = schedule[schedule.length - 1].date;
    while (round <= totalRounds) {
      const nextSearchStart = new Date(lastDate);
      nextSearchStart.setDate(nextSearchStart.getDate() + 1);
      
      const nextValidDates = getMatchDates(nextSearchStart, farFuture, matchDays);
      if (!nextValidDates.length) break;
      
      const nextValid = nextValidDates[0];
      schedule.push({ date: nextValid, rounds: [round] });
      lastDate = nextValid;
      round++;
      warning = true;
    }
  }
  
  const roundToDateMap = {};
  schedule.forEach(slot => {
    slot.rounds.forEach(r => {
      roundToDateMap[r] = slot.date;
    });
  });
  
  const updatedMatches = matches.map(match => {
    const date = roundToDateMap[match.roundIndex];
    return {
      ...match,
      scheduledAt: date ? date.toISOString() : null,
      playedAt: null
    };
  });
  
  if (warning) {
    showAlert("⚠ Schedule extended beyond tournament end date on your selected match days.");
  }
  
  return updatedMatches;
}


async function loadHallOfFame() {
  const container =
    document.getElementById("hallOfFameList");
  
  if (!container) return;
  
  try {
    showLoader();
    
    const hallOfFame = await getHallOfFame();
    
    if (!hallOfFame) {
      container.innerHTML = "";
      return;
    }
    
    renderHallOfFame(hallOfFame);
    
    
  } catch (err) {
    console.error("Failed to load Hall of Fame:", err);
    
    container.innerHTML = `
      <div class="empty-state">
        Failed to load Hall of Fame.
      </div>
    `;
    
  } finally {
    hideLoader();
  }
}


async function showHallOfFameEditor() {
  
  closeMenu();
  showLoader();
  const hallOfFame = await getHallOfFame();
  
  if (!hallOfFame) {
    container.innerHTML = "";
    return;
  }
  
  openHallOfFameEditor(hallOfFame);
  hideLoader();
}

function closeHallofFameEditor() {
  document.getElementById("hallOfFameAdminPanel").style.display = "none"
}

async function openHallOfFame() {
  goBackHome();
  leaveHome()
  const mySection =
    document.getElementById(
      "mySection"
    );
  const noticeBoard =
    document.getElementById(
      "noticeSection"
    );
  const hallOfFameSection =
    document.getElementById(
      "hallOfFameSection"
    );
  if (
    !hallOfFameSection
  ) {
    return;
  }
  if (mySection) {
    mySection.style.display =
      "none";
  }
  if (noticeBoard) {
    noticeBoard.style.display =
      "none";
  }
  hallOfFameSection.style.display =
    "block";
  await loadHallOfFame();
}

function closeHallOfFame() {
  const hallOfFameSection =
    document.getElementById(
      "hallOfFameSection"
    );
  const mySection =
    document.getElementById(
      "mySection"
    );
  const noticeBoard =
    document.getElementById(
      "noticeSection"
    );
  if (hallOfFameSection) {
    hallOfFameSection.style.display =
      "none";
  }
  if (mySection) {
    mySection.style.display =
      "block";
  }
  if (noticeBoard) {
    noticeBoard.style.display =
      "block";
  }
}

function openHallOfFameEditor(hallOfFame) {
  const panel =
    document.getElementById("hallOfFameAdminPanel");
  
  if (!panel) return;
  
  hallOfFameAdminData = JSON.parse(
    JSON.stringify(hallOfFame || { categories: [] })
  );
  
  hallOfFameAdminData.categories ||= [];
  
  panel.style.display = "block";
  
  renderHallOfFameAdminEditor();
}

function renderHallOfFameAdminEditor() {
  const container =
    document.getElementById("hallOfFameAdminList");
  
  if (!container || !hallOfFameAdminData) return;
  
  container.innerHTML =
    hallOfFameAdminData.categories.map(
      (category, categoryIndex) => `
        <div class="hallOfFameAdminCategory">

          <div class="hallOfFameAdminCategoryTop">
            <input
              type="text"
              value="${escapeHtml(category.icon || "🏆")}"
              placeholder="Icon"
              oninput="
                updateHallOfFameCategoryIcon(
                  ${categoryIndex},
                  this.value
                )
              "
            >

            <input
              type="text"
              value="${escapeHtml(category.title || "")}"
              placeholder="Category title"
              oninput="
                updateHallOfFameCategoryTitle(
                  ${categoryIndex},
                  this.value
                )
              "
            >

            <button
              type="button"
              onclick="
                deleteHallOfFameCategory(
                  ${categoryIndex}
                )
              "
            >
              Delete
            </button>
          </div>

          <div class="hallOfFameAdminWinners">
            ${(category.winners || []).map(
              (winner, winnerIndex) => `
                <div class="hallOfFameAdminWinner">

                  <input
                    type="text"
                    value="${escapeHtml(winner.name || "")}"
                    placeholder="Competitor name"
                    oninput="
                      updateHallOfFameWinnerName(
                        ${categoryIndex},
                        ${winnerIndex},
                        this.value
                      )
                    "
                  >

                  <button
                    type="button"
                    onclick="
                      changeHallOfFameWins(
                        ${categoryIndex},
                        ${winnerIndex},
                        -1
                      )
                    "
                  >
                    −
                  </button>

                  <span>
                    ${Number(winner.wins) || 0}
                  </span>

                  <button
                    type="button"
                    onclick="
                      changeHallOfFameWins(
                        ${categoryIndex},
                        ${winnerIndex},
                        1
                      )
                    "
                  >
                    +
                  </button>

                  <button
                    type="button"
                    onclick="
                      deleteHallOfFameWinner(
                        ${categoryIndex},
                        ${winnerIndex}
                      )
                    "
                  >
                    Delete
                  </button>

                </div>
              `
            ).join("")}
          </div>

          <button
            type="button"
            onclick="
              addHallOfFameWinner(
                ${categoryIndex}
              )
            "
          >
            + Add Winner
          </button>

        </div>
      `
    ).join("");
}

function updateHallOfFameCategoryIcon(
  categoryIndex,
  value
) {
  hallOfFameAdminData
    .categories[categoryIndex]
    .icon = value;
}

function updateHallOfFameCategoryTitle(
  categoryIndex,
  value
) {
  hallOfFameAdminData
    .categories[categoryIndex]
    .title = value;
}

function updateHallOfFameWinnerName(
  categoryIndex,
  winnerIndex,
  value
) {
  hallOfFameAdminData
    .categories[categoryIndex]
    .winners[winnerIndex]
    .name = value;
}

function changeHallOfFameWins(
  categoryIndex,
  winnerIndex,
  amount
) {
  const winner =
    hallOfFameAdminData
    .categories[categoryIndex]
    .winners[winnerIndex];
  
  winner.wins =
    Math.max(
      0,
      Number(winner.wins || 0) + amount
    );
  
  renderHallOfFameAdminEditor();
}

function addHallOfFameWinner(categoryIndex) {
  hallOfFameAdminData
    .categories[categoryIndex]
    .winners ||= [];
  
  hallOfFameAdminData
    .categories[categoryIndex]
    .winners.push({
      name: "New Competitor",
      wins: 1
    });
  
  renderHallOfFameAdminEditor();
}

function deleteHallOfFameWinner(
  categoryIndex,
  winnerIndex
) {
  hallOfFameAdminData
    .categories[categoryIndex]
    .winners.splice(
      winnerIndex,
      1
    );
  
  renderHallOfFameAdminEditor();
}

function addHallOfFameCategory() {
  hallOfFameAdminData.categories.push({
    icon: "🏆",
    id: `hall-${Date.now()}`,
    title: "New Category",
    winners: []
  });
  
  renderHallOfFameAdminEditor();
}

function deleteHallOfFameCategory(
  categoryIndex
) {
  hallOfFameAdminData.categories.splice(
    categoryIndex,
    1
  );
  
  renderHallOfFameAdminEditor();
}


async function importTournamentsData(jsonString) {
  try {
    const token = getToken();
    
    if (!token) {
      showAlert("Invalid session. Please log in again.");
      return;
    }
    
    const competitionId = selectedCompetitionId;
    
    if (!competitionId) {
      showAlert("Please select a competition before importing.");
      return;
    }
    
    const importedData = JSON.parse(jsonString);
    
    if (!importedData) {
      showAlert("Invalid backup file structure.");
      return;
    }
    
    const tournament = Array.isArray(importedData) ?
      importedData[0] :
      importedData;
    
    if (!tournament || typeof tournament !== "object") {
      showAlert("Invalid tournament data.");
      return;
    }
    
    const name = tournament.name || tournament.title;
    
    if (!name) {
      showAlert("Imported file is missing a tournament name.");
      return;
    }
    
    showLoader();
    
    const payload = {
      name,
      format: tournament.format || "league",
      competitionId,
      season: tournament.season || "Season 1",
      seasonStatus: tournament.seasonStatus || "upcoming",
      startDate: tournament.startDate ||
        new Date().toISOString().split("T")[0],
      endDate: tournament.endDate ||
        new Date().toISOString().split("T")[0],
      matchDays: Array.isArray(tournament.matchDays) &&
        tournament.matchDays.length ?
        tournament.matchDays : [1],
      tournamentImage: typeof tournament.tournamentImage === "string" ?
        tournament.tournamentImage : null
    };
    
    const result = await createTournament(payload);
    
    if (!result?.success) {
      throw new Error(
        result?.message ||
        "Failed to create imported tournament."
      );
    }
    
    const newTournament = result.tournament;
    
    if (!newTournament?.id) {
      throw new Error(
        "Tournament was created but no tournament ID was returned."
      );
    }
    
    const patchUpdates = {};
    
    const fields = [
      "teams",
      "teamLogos",
      "matches",
      "table",
      "groups",
      "groupMatches",
      "groupTables",
      "qualifiedTeams",
      "knockoutMatches",
      "settings"
    ];
    
    fields.forEach(field => {
      if (tournament[field] !== undefined) {
        patchUpdates[field] = tournament[field];
      }
    });
    
    if (Object.keys(patchUpdates).length > 0) {
      try {
        await updateTournament(
          newTournament.id, { updates: patchUpdates }
        );
      } catch (err) {
        console.warn(
          "Tournament created, but internal data restore failed:",
          err
        );
      }
    }
    
    if (Array.isArray(window.myTournaments)) {
      window.myTournaments.unshift(newTournament);
    }
    
    showAlert(
      `Tournament "${name}" imported successfully!`
    );
    
    await openCompetition();
    
  } catch (err) {
    console.error("Import error:", err);
    showAlert(
      err?.message ||
      "Failed to import tournament data."
    );
  } finally {
    hideLoader();
  }
}

async function saveSubmissionDeadline() {
  const tournament = getCurrentTournament();
  
  if (!tournament) {
    showAlert("No tournament selected.");
    return;
  }
  
  const fromRound = Number(
    document.getElementById("submissionFromRound").value
  );
  
  const toRound = Number(
    document.getElementById("submissionToRound").value
  );
  
  const deadlineValue =
    document.getElementById("submissionDeadline").value;
  
  const enabled =
    document.getElementById("submissionDeadlineEnabled").checked;
  
  if (
    !Number.isInteger(fromRound) ||
    !Number.isInteger(toRound)
  ) {
    showAlert("Enter a valid round range.");
    return;
  }
  
  if (fromRound < 1 || toRound < fromRound) {
    showAlert("Invalid round range.");
    return;
  }
  
  if (!deadlineValue) {
    showAlert("Please select a deadline.");
    return;
  }
  
  const deadline =
    new Date(deadlineValue).getTime();
  
  if (
    !Number.isFinite(deadline) ||
    deadline <= Date.now()
  ) {
    showAlert("Deadline must be a future date or time.");
    return;
  }
  
  showLoader();
  
  try {
    const submissionDeadline =
      await updateSubmissionDeadline(
        tournament.id,
        fromRound,
        toRound,
        deadline,
        enabled
      );
    
    tournament.settings =
      tournament.settings || {};
    
    tournament.settings.submissionDeadline =
      submissionDeadline;
    
    showActionModal(
      "Submission deadline updated successfully.",
      "success"
    );
    
  } catch (err) {
    showAlert(
      err.message ||
      "Failed to update submission deadline."
    );
    
  } finally {
    closeSubmissionDeadlineModal();
    hideLoader();
  }
}

function loadSubmissionDeadlineSettings(tournament) {
  const settings =
    tournament?.settings?.submissionDeadline;
  
  const fromInput =
    document.getElementById("submissionFromRound");
  
  const toInput =
    document.getElementById("submissionToRound");
  
  const deadlineInput =
    document.getElementById("submissionDeadline");
  
  const enabledInput =
    document.getElementById("submissionDeadlineEnabled");
  
  if (!fromInput || !toInput || !deadlineInput || !enabledInput) {
    return;
  }
  
  if (!settings) {
    fromInput.value = 1;
    toInput.value = 1;
    deadlineInput.value = "";
    enabledInput.checked = false;
    return;
  }
  
  fromInput.value =
    settings.fromRound ?? 1;
  
  toInput.value =
    settings.toRound ?? settings.fromRound ?? 1;
  
  enabledInput.checked =
    settings.enabled === true;
  
  if (settings.deadline) {
    const date =
      new Date(settings.deadline);
    
    const offset =
      date.getTimezoneOffset() * 60000;
    
    deadlineInput.value =
      new Date(
        date.getTime() - offset
      )
      .toISOString()
      .slice(0, 16);
  } else {
    deadlineInput.value = "";
  }
}





function loadSubmissionDeadlineCountdown(tournament) {
  if (submissionDeadlineInterval) {
    clearInterval(submissionDeadlineInterval);
    submissionDeadlineInterval = null;
  }

  const element = document.getElementById(
    "submissionDeadlineCountdown"
  );

  if (!element) return;

  if (tournament?.season_status === "completed") {
    element.innerHTML = "";
    element.className = "";
    element.style.display = "none";
    return;
  }

  element.innerHTML = "";
  element.className = "";
  element.style.display = "none";
  
  const settings =
    tournament?.settings?.submissionDeadline;

  if (
    !settings ||
    settings.enabled !== true ||
    !settings.deadline
  ) {
    return;
  }

  const deadline = Number(settings.deadline);

  if (!Number.isFinite(deadline) || deadline <= 0) {
    return;
  }

  element.style.display = "block";

  function renderExpiredMessage() {
    element.className = "deadline-expired";

    element.innerHTML = `
      <div class="deadline-label">
        COUNTDOWN TO DEADLINE
      </div>

      <div class="deadline-expired-message">
        <span class="deadline-expired-icon">
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="13" r="8"/>
            <path d="M12 9v4l2 2"/>
            <path d="M9 2h6"/>
            <path d="M12 2v3"/>
          </svg>
        </span>

        <span>Deadline has passed</span>
      </div>
    `;
  }

  element.innerHTML = `
    <div class="deadline-label">
      COUNTDOWN TO DEADLINE
    </div>

    <div class="deadline-digital">
      <div class="deadline-main-units">
        <div class="deadline-unit">
          <div class="deadline-days">00</div>
          <span>DAYS</span>
        </div>

        <div class="deadline-unit">
          <div class="deadline-hours">00</div>
          <span>HRS</span>
        </div>
      </div>

      <div class="deadline-separator">:</div>

      <div class="deadline-small-units">
        <div class="deadline-small-unit">
          <span class="deadline-minutes">00</span>
          <small>MIN</small>
        </div>

        <div class="deadline-small-unit">
          <span class="deadline-seconds">00</span>
          <small>SEC</small>
        </div>
      </div>
    </div>
  `;

  const daysElement =
    element.querySelector(".deadline-days");

  const hoursElement =
    element.querySelector(".deadline-hours");

  const minutesElement =
    element.querySelector(".deadline-minutes");

  const secondsElement =
    element.querySelector(".deadline-seconds");

  function updateCountdown() {
    const remaining = deadline - Date.now();

    if (remaining <= 0) {
      renderExpiredMessage();

      clearInterval(submissionDeadlineInterval);
      submissionDeadlineInterval = null;
      return;
    }

    const totalSeconds = Math.floor(
      remaining / 1000
    );

    const days = Math.floor(
      totalSeconds / 86400
    );

    const hours = Math.floor(
      (totalSeconds % 86400) / 3600
    );

    const minutes = Math.floor(
      (totalSeconds % 3600) / 60
    );

    const seconds = totalSeconds % 60;

    daysElement.textContent =
      String(days).padStart(2, "0");

    hoursElement.textContent =
      String(hours).padStart(2, "0");

    minutesElement.textContent =
      String(minutes).padStart(2, "0");

    secondsElement.textContent =
      String(seconds).padStart(2, "0");

    element.classList.toggle(
      "is-urgent",
      remaining <= 30 * 60 * 1000
    );
  }

  updateCountdown();

  if (deadline > Date.now()) {
    submissionDeadlineInterval = setInterval(
      updateCountdown,
      1000
    );
  }
}


async function buildFixturesFromMatches(
  matches,
  tournamentId
) {
  const teams = await getTeams(tournamentId);
  
  const teamMap = {};
  
  teams.forEach(team => {
    teamMap[String(team.id)] = team;
  });
  
  return matches.map(match => {
    const homeTeam =
      teamMap[String(match.home_team_id)];
    
    const awayTeam =
      teamMap[String(match.away_team_id)];
    
    return {
      ...match,
      home: homeTeam?.name || "Unknown Team",
      away: awayTeam?.name || "Unknown Team",
      homeGoals: match.home_score,
      awayGoals: match.away_score,
      played: Number(match.played) === 1,
      playedAt: match.played_at,
      scheduledAt: match.scheduled_at,
      homeLogo: homeTeam?.logo || null,
      awayLogo: awayTeam?.logo || null
    };
  });
}

async function loadTournamentFixtures(
  tournamentId
) {
  if (!tournamentId) {
    throw new Error(
      "Tournament ID is required."
    );
  }
  
  if (
    fixturesLoaded &&
    String(fixturesTournamentId) ===
    String(tournamentId)
  ) {
    return fixtures;
  }
  
  const matches =
    await getTournamentMatches(
      tournamentId
    );
  
  fixtures =
    await buildFixturesFromMatches(
      matches,
      tournamentId
    );
  
  fixturesTournamentId =
    tournamentId;
  
  fixturesLoaded =
    true;
  
  return fixtures;
}



function checkSubmissionAlerts(
  tournament
) {
  if (
    !tournament ||
    !Array.isArray(fixtures) ||
    !fixtures.length
  ) {
    return;
  }
  
  const user =
    getCurrentUser();
  
  if (!user) return;
  
  const tournamentId =
    String(tournament.id);
  
  if (
    submissionAlertedTournaments.has(
      tournamentId
    )
  ) {
    return;
  }
  
  const role =
    String(
      user.role ||
      tournament.user_role ||
      ""
    ).toLowerCase();
  
  if (role === "admin") {
    const hasPending =
      fixtures.some(match =>
        String(
          match.submission_status || ""
        ).toLowerCase() === "pending"
      );
    
    if (!hasPending) {
      return;
    }
    
    submissionAlertedTournaments.add(
      tournamentId
    );
    
    showAlert(
      "You have a pending match submission to review."
    );
    
    return;
  }
  
  const player =
    tournament.tournament_players?.find(
      item =>
      String(item.user_id) ===
      String(user.id)
    );
  
  if (!player?.team_id) {
    return;
  }
  
  const hasRejected =
    fixtures.some(match => {
      const status =
        String(
          match.submission_status || ""
        ).toLowerCase();
      
      const isMyMatch =
        String(match.home_team_id) ===
        String(player.team_id) ||
        String(match.away_team_id) ===
        String(player.team_id);
      
      return (
        isMyMatch &&
        status === "rejected"
      );
    });
  
  if (!hasRejected) {
    return;
  }
  
  submissionAlertedTournaments.add(
    tournamentId
  );
  
  showAlert(
    "Your match submission was rejected."
  );
}



async function buildTableFromTournamentPlayers(tournament) {
  if (
    !tournament ||
    !Array.isArray(tournament.tournament_players)
  ) {
    return [];
  }

  const fixtures =
    await loadTournamentFixtures(tournament.id);

  const groupMatches = (fixtures || []).filter(
    match => match.match_type === "group"
  );

  const settings =
    readTournamentSettings(tournament);

  const isSingleGroup =
    settings.tournamentMode === "champions_league" ||
    (
      settings.isChampionsLeague === true &&
      settings.groupFormat === "single"
    );

  const teamGroupMap = new Map();
  const groupsMap = new Map();

  groupMatches.forEach(match => {
    const groupId = match.group_id;

    if (!groupId) return;

    let groupName =
      match.round?.match(/Group (.+?) - Round/i)?.[1];

    if (!groupName) {
      groupName = isSingleGroup
        ? "League Phase"
        : `Group ${groupsMap.size + 1}`;
    }

    if (!groupsMap.has(groupId)) {
      groupsMap.set(groupId, {
        id: groupId,
        name: groupName
      });
    }

    const group = groupsMap.get(groupId);

    if (match.home_team_id) {
      teamGroupMap.set(match.home_team_id, group);
    }

    if (match.away_team_id) {
      teamGroupMap.set(match.away_team_id, group);
    }
  });

  const table =
    tournament.tournament_players
    .filter(
      player =>
        player &&
        player.team_id
    )
    .map(player => {
      const gf =
        Number(player.gf) || 0;

      const ga =
        Number(player.ga) || 0;

      const group =
        teamGroupMap.get(player.team_id);

      return {
        id: player.team_id,
        name: player.team_name ||
          player.team?.name ||
          "",
        logo: player.team_logo ||
          player.team?.logo ||
          null,
        played: Number(player.played) || 0,
        wins: Number(player.wins) || 0,
        draws: Number(player.draws) || 0,
        losses: Number(player.losses) || 0,
        gf,
        ga,
        gd: gf - ga,
        pts: Number(player.points) || 0,
        has_point_deduction:
          Number(player.has_point_deduction) === 1,
        groupId: group?.id || null,
        groupName: group?.name || null
      };
    });

  table.sort((a, b) => {
    if (b.pts !== a.pts) {
      return b.pts - a.pts;
    }

    if (b.gd !== a.gd) {
      return b.gd - a.gd;
    }

    if (b.gf !== a.gf) {
      return b.gf - a.gf;
    }

    return a.name.localeCompare(b.name);
  });

  table.forEach((team, index) => {
    team.pos = index + 1;
  });

  return table;
}

async function rebuildTableFromMatches(
  shouldRender = true
) {
  const tournament =
    getCurrentTournament();

  if (!tournament) return;

  if (
    cachedTournamentId === tournament.id &&
    tableCache
  ) {
    if (
      shouldRender &&
      typeof renderTable === "function"
    ) {
      renderTable(tableCache);
    }

    return tableCache;
  }

  showLoader();

  try {
    const table =
      await buildTableFromTournamentPlayers(
        tournament
      );

    tableCache = table;

    cachedTournamentId =
      tournament.id;

    tournament.table = table;

    if (
      shouldRender &&
      typeof renderTable === "function"
    ) {
      renderTable(table);
    }

    return table;

  } catch (err) {
    console.error(
      "[rebuildTableFromMatches]",
      err
    );

    showAlert(
      err.message ||
      "Failed to rebuild table."
    );

  } finally {
    hideLoader();
  }
}

async function loadTournamentTeams(tournamentId) {
  if (!tournamentId) {
    throw new Error("Tournament ID is required.");
  }
  
  if (
    Array.isArray(
      teamsByTournament[tournamentId]
    ) &&
    teamsByTournament[tournamentId].length
  ) {
    return teamsByTournament[tournamentId];
  }
  
  const teams =
    await getTeams(tournamentId);
  
  teamsByTournament[tournamentId] =
    Array.isArray(teams) ?
    teams : [];
  
  return teamsByTournament[tournamentId];
}

async function openMatchContacts(match) {
  const existing =
    document.getElementById(
      "matchContactsModal"
    );
  if (existing) {
    existing.remove();
  }
  const homeTeamId =
    match.home_team_id ||
    match.homeTeamId;
  const awayTeamId =
    match.away_team_id ||
    match.awayTeamId;
  const homeName =
    match.home || "Home";
  const awayName =
    match.away || "Away";
  const homeLogo =
    match.homeLogo || null;
  const awayLogo =
    match.awayLogo || null;
  const modal =
    document.createElement("div");
  modal.id =
    "matchContactsModal";
  modal.className =
    "match-contacts-modal";
  modal.innerHTML = `
    <div class="match-contacts-backdrop"></div>
    <div
      class="match-contacts-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="matchContactsTitle"
    >
      <div class="match-contacts-header">
        <div>
          <h3 id="matchContactsTitle">
            Team Contacts
          </h3>
          <p>
            Select a team to view their contact
          </p>
        </div>
        <button
          type="button"
          class="match-contacts-close"
          aria-label="Close"
        >
          ×
        </button>
      </div>
      <div class="match-contacts-teams">
        <button
          type="button"
          class="match-contact-team"
          data-team-id="${homeTeamId || ""}"
        >
          <div class="match-contact-team-logo">
            ${
              homeLogo
                ? `
                  <img
                    src="${homeLogo}"
                    alt="${homeName}"
                  >
                `
                : `
                  <span>?</span>
                `
            }
          </div>
          <div class="match-contact-team-info">
            <span class="match-contact-team-name">
              ${homeName}
            </span>
            <span class="match-contact-team-action">
              View contact
            </span>
          </div>
          <span class="match-contact-arrow">
            ›
          </span>
        </button>
        <button
          type="button"
          class="match-contact-team"
          data-team-id="${awayTeamId || ""}"
        >
          <div class="match-contact-team-logo">
            ${
              awayLogo
                ? `
                  <img
                    src="${awayLogo}"
                    alt="${awayName}"
                  >
                `
                : `
                  <span>?</span>
                `
            }
          </div>
          <div class="match-contact-team-info">
            <span class="match-contact-team-name">
              ${awayName}
            </span>
            <span class="match-contact-team-action">
              View contact
            </span>
          </div>
          <span class="match-contact-arrow">
            ›
          </span>
        </button>
      </div>
      <div
        class="match-contact-details"
        hidden
      ></div>
    </div>
  `;
  document.body.appendChild(
    modal
  );
  const closeModal = () => {
    modal.remove();
  };
  const closeBtn =
    modal.querySelector(
      ".match-contacts-close"
    );
  const backdrop =
    modal.querySelector(
      ".match-contacts-backdrop"
    );
  closeBtn.onclick =
    closeModal;
  backdrop.onclick =
    closeModal;
  const teamButtons =
    modal.querySelectorAll(
      ".match-contact-team"
    );
  const details =
    modal.querySelector(
      ".match-contact-details"
    );
  teamButtons.forEach(
    (button) => {
      button.onclick =
        async () => {
          const teamId =
            button.dataset.teamId;
          if (!teamId) {
            showAlert(
              "Team information is unavailable."
            );
            return;
          }
          teamButtons.forEach(
            item => {
              item.disabled = true;
            }
          );
          details.hidden =
            false;
          details.innerHTML = `
            <div class="match-contact-loading">
              Loading contact...
            </div>
          `;
          try {
            const token =
              getToken();
            if (!token) {
              throw new Error(
                "You are not logged in."
              );
            }
            const res =
              await apiRequest(
                `${API}/teams/${encodeURIComponent(
                  teamId
                )}/contact`,
                {
                  method: "GET",
                  headers: {
                    Authorization: token
                  }
                },
                () =>
                openMatchContacts(
                  match
                )
              );
            if (!res) {
              return;
            }
            const result =
              await res.json();
            if (
              !res.ok ||
              !result.success
            ) {
              throw new Error(
                result.message ||
                "Failed to load team contact."
              );
            }
            const contact =
              result.contact || {};
            const username =
              contact.username ||
              "Not available";
            const phone =
              contact.phone ||
              null;
            let whatsappNumber = null;
            if (phone) {
              let cleaned =
                String(phone)
                .replace(
                  /[^\d+]/g,
                  ""
                );
              if (
                cleaned.startsWith("+")
              ) {
                cleaned =
                  cleaned.substring(1);
              }
              if (
                cleaned.startsWith("0")
              ) {
                cleaned =
                  "234" +
                  cleaned.substring(1);
              }
              whatsappNumber =
                cleaned;
            }
            details.innerHTML = `
              <div class="match-contact-details-inner">
                <div class="match-contact-details-header">
                  <strong>
                    ${contact.team_name || "Team"}
                  </strong>
                </div>
                <div class="match-contact-info-row">
                  <span class="match-contact-info-label">
                    Owner
                  </span>
                  <span class="match-contact-info-value">
                    ${username}
                  </span>
                </div>
                <div class="match-contact-info-row">
                  <span class="match-contact-info-label">
                    WhatsApp
                  </span>
                  <span class="match-contact-info-value">
                    ${
                      whatsappNumber
                        ? `
                          <a
                            href="https://wa.me/${whatsappNumber}"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            ${phone}
                          </a>
                        `
                        : `
                          Not provided
                        `
                    }
                  </span>
                </div>
              </div>
            `;
          } catch (error) {
            console.error(
              "[openMatchContacts]",
              error
            );
            details.innerHTML = `
              <div class="match-contact-error">
                ${
                  error.message ||
                  "Failed to load contact."
                }
              </div>
            `;
          } finally {
            teamButtons.forEach(
              item => {
                item.disabled = false;
              }
            );
          }
        };
    }
  );
}


async function importTeams() {
  const current = getCurrentTournament();

  if (!current?.id) {
    showAlert("No tournament is currently selected.");
    return;
  }

  const token = getToken();

  if (!token) {
    showAlert("You must be logged in.");
    return;
  }

  showLoader();

  try {
    const res = await apiRequest(
      `${API}/tournaments/importable`,
      {
        method: "GET",
        headers: {
          Authorization: token
        }
      },
      () => importTeams()
    );

    if (!res) {
      throw new Error("No response from server.");
    }

    const result = await res.json();

    if (!res.ok || !result.success) {
      throw new Error(
        result.message || "Failed to load tournaments."
      );
    }

    const tournaments = (result.tournaments || [])
      .filter(t => String(t.id) !== String(current.id));

    if (!tournaments.length) {
      throw new Error("No tournaments available.");
    }

    const html = tournaments.map(t => {
      const season =
        t.season ||
        t.volume ||
        t.season_name ||
        "";

      return `
        <button
          type="button"
          class="list-item-btn"
          data-import-tournament="${t.id}"
        >
          <span class="import-tournament-name">
            ${t.name || "Untitled Tournament"}
          </span>

          <small class="import-tournament-season">
            ${season}
          </small>
        </button>
      `;
    }).join("");

    hideLoader();

    openListModal("Import Teams From", html);

  } catch (err) {
    console.error("[importTeams]", err);

    showAlert(
      err.message || "Failed to load tournaments."
    );

    hideLoader();
  }
}

document.addEventListener("click", function(e) {
  const btn = e.target.closest(
    ".list-item-btn[data-import-tournament]"
  );
  
  if (!btn) return;
  
  const sourceId = btn.dataset.importTournament;
  
  showImportablePlayers(sourceId);
});


async function showImportablePlayers(sourceId) {
  const current = getCurrentTournament();

  if (!current?.id) {
    showAlert("No tournament is currently selected.");
    return;
  }

  showLoader();

  try {
    const tournament = await getTournament(sourceId);

    if (!tournament) {
      throw new Error("Source tournament not found.");
    }

    const players = (
      tournament.tournament_players || []
    ).filter(player =>
      player.status === "accepted"
    );

    if (!players.length) {
      throw new Error(
        "This tournament has no accepted registered players."
      );
    }

    const existingTeamIds = new Set(
      (current.tournament_players || []).map(
        player => String(player.team_id)
      )
    );

    const availablePlayers = players.filter(
      player =>
        !existingTeamIds.has(String(player.team_id))
    );

    if (!availablePlayers.length) {
      throw new Error(
        "All registered teams are already in this tournament."
      );
    }

    const html = `
      <div class="import-player-selection">
        <div class="import-selection-header">
          <div>
            <strong>${tournament.name || "Tournament"}</strong>
            <small>${tournament.season || ""}</small>
          </div>

          <label>
            <input
              type="checkbox"
              id="selectAllImportPlayers"
              checked
            >
            Select all
          </label>
        </div>

        <div class="import-player-list">
          ${availablePlayers.map(player => `
            <label class="import-player-item">
              <input
                type="checkbox"
                class="import-player-checkbox"
                value="${player.team_id}"
                checked
              >

              <img
                src="${player.team_logo || ""}"
                alt=""
                onerror="this.style.display='none'"
              >

              <span>
                <strong>${player.team_name || "Unnamed Team"}</strong>
                <small>${player.username || "Unknown Player"}</small>
              </span>
            </label>
          `).join("")}
        </div>

        <div class="import-selection-footer">
          <span>${availablePlayers.length} available teams</span>

          <button
            type="button"
            id="confirmImportSelectedPlayers"
            class="primary-btn"
          >
            Import Selected
          </button>
        </div>
      </div>
    `;

    hideLoader();

    openListModal("Select Teams to Import", html);

    const selectAll = document.getElementById(
      "selectAllImportPlayers"
    );

    const checkboxes = document.querySelectorAll(
      ".import-player-checkbox"
    );

    selectAll.addEventListener("change", function() {
      checkboxes.forEach(checkbox => {
        checkbox.checked = selectAll.checked;
      });
    });

    checkboxes.forEach(checkbox => {
      checkbox.addEventListener("change", function() {
        selectAll.checked = [...checkboxes].every(
          item => item.checked
        );
      });
    });

    document.getElementById(
      "confirmImportSelectedPlayers"
    ).onclick = function() {
      const selectedTeamIds = [
        ...checkboxes
      ]
        .filter(checkbox => checkbox.checked)
        .map(checkbox => checkbox.value);

      if (!selectedTeamIds.length) {
        showAlert("Select at least one team to import.");
        return;
      }

      importSelectedTeams(
        sourceId,
        selectedTeamIds
      );
    };

  } catch (err) {
    console.error("[showImportablePlayers]", err);

    showAlert(
      err.message || "Failed to load registered players."
    );
  } finally {
    hideLoader();
  }
}


async function importSelectedTeams(sourceId, teamIds) {
  const current = getCurrentTournament();

  if (!current?.id) {
    showAlert("No tournament is currently selected.");
    return;
  }

  const token = getToken();

  if (!token) {
    showAlert("You must be logged in.");
    return;
  }

  showLoader();

  try {
    const res = await apiRequest(
      `${API}/tournaments/${encodeURIComponent(current.id)}/import-teams`,
      {
        method: "POST",
        headers: {
          Authorization: token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          source_tournament_id: sourceId,
          team_ids: teamIds
        })
      },
      () => importSelectedTeams(sourceId, teamIds)
    );

    if (!res) {
      throw new Error("No response from server.");
    }

    const result = await res.json();

    if (!res.ok || !result.success) {
      throw new Error(
        result.message || "Failed to import teams."
      );
    }

    current.tournament_players = result.players || [];

    tableCache = null;
    cachedTournamentId = null;

    if (current.format === "league") {
      await rebuildTableFromMatches();
    } else {
      await renderFullBracket();
    }

    if (typeof renderTeams === "function") {
      renderTeams();
    }

    closeListModal();

    showActionModal(
      result.message || "Selected teams imported successfully.",
      "success"
    );

  } catch (err) {
    console.error("[importSelectedTeams]", err);

    showAlert(
      err.message || "Failed to import teams."
    );
  } finally {
    hideLoader();
  }
}


async function importAllTeamsFromTournament(
  sourceId
) {
  const current =
    getCurrentTournament();
  
  if (!current?.id) {
    showAlert(
      "No tournament is currently selected."
    );
    return;
  }
  
  if (!sourceId) {
    showAlert(
      "Source tournament is required."
    );
    return;
  }
  
  if (
    String(sourceId) ===
    String(current.id)
  ) {
    showAlert(
      "You cannot import from the current tournament."
    );
    return;
  }
  
  const token =
    getToken();
  
  if (!token) {
    showAlert(
      "You must be logged in."
    );
    return;
  }
  
  showLoader();
  
  try {
    const res =
      await apiRequest(
        `${API}/tournaments/${encodeURIComponent(
          current.id
        )}/import-teams`,
        {
          method: "POST",
          headers: {
            Authorization: token,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            source_tournament_id: sourceId
          })
        },
        () =>
        importAllTeamsFromTournament(
          sourceId
        )
      );
    
    if (!res) {
      throw new Error(
        "No response from server."
      );
    }
    
    const result =
      await res.json();
    
    if (
      !res.ok ||
      !result.success
    ) {
      throw new Error(
        result.message ||
        "Failed to import teams."
      );
    }
    
    const updatedPlayers =
      Array.isArray(result.players) ?
      result.players : [];
    
    const tournament =
      getCurrentTournament();
    
    if (
      tournament &&
      String(tournament.id) ===
      String(current.id)
    ) {
      if (
        !Array.isArray(
          tournament.tournament_players
        )
      ) {
        tournament.tournament_players = [];
      }
      
      const existingPlayers =
        new Map(
          tournament.tournament_players.map(
            player => [
              String(
                player.team_id
              ),
              player
            ]
          )
        );
      
      updatedPlayers.forEach(
        player => {
          existingPlayers.set(
            String(
              player.team_id
            ),
            player
          );
        }
      );
      
      tournament.tournament_players =
        Array.from(
          existingPlayers.values()
        );
      
      tableCache = null;
      cachedTournamentId = null;
      
      if (
        tournament.format ===
        "league"
      ) {
        await rebuildTableFromMatches();
      } else {
        await renderFullBracket();
      }
      
      if (
        typeof renderTeams ===
        "function"
      ) {
        renderTeams();
      }
    }
    
    closeListModal();
    
    showActionModal(
      result.message ||
      "Teams imported successfully.",
      "success"
    );
    
  } catch (err) {
    console.error(
      "[importAllTeamsFromTournament]",
      err
    );
    
    showAlert(
      err.message ||
      "Failed to import teams."
    );
    
  } finally {
    hideLoader();
  }
}
async function removeTournamentPlayer(
  playerId
) {
  const current =
    getCurrentTournament();
  
  if (!current?.id) {
    showAlert(
      "No tournament is currently selected."
    );
    return;
  }
  
  if (!playerId) {
    showAlert(
      "Player is required."
    );
    return;
  }
  
  const player =
    Array.isArray(
      current.tournament_players
    ) ?
    current.tournament_players.find(
      item =>
      String(item.id) ===
      String(playerId)
    ) :
    null;
  
  const teamName =
    player?.team_name ||
    player?.team?.name ||
    "this team";
  
  showConfirmModal(
    `Are you sure you want to remove ${teamName} from this tournament?`,
    "Remove",
    "Cancel"
  );
  
  confirmYes = async () => {
    closeConfirmModal();
    
    const token =
      getToken();
    
    if (!token) {
      showAlert(
        "You must be logged in."
      );
      return;
    }
    
    showLoader();
    
    try {
      const tournamentId =
        current.id;
      
      const res =
        await apiRequest(
          `${API}/tournaments/${encodeURIComponent(
            tournamentId
          )}/players/${encodeURIComponent(
            playerId
          )}`,
          {
            method: "DELETE",
            headers: {
              Authorization: token
            }
          },
          () =>
          removeTournamentPlayer(
            playerId
          )
        );
      
      if (!res) {
        throw new Error(
          "No response from server."
        );
      }
      
      const result =
        await res.json();
      
      if (
        !res.ok ||
        !result.success
      ) {
        throw new Error(
          result.message ||
          "Failed to remove player."
        );
      }
      
      const tournament =
        getCurrentTournament();
      
      if (
        tournament &&
        String(tournament.id) ===
        String(tournamentId)
      ) {
        if (
          !Array.isArray(
            tournament.tournament_players
          )
        ) {
          tournament.tournament_players = [];
        }
        
        tournament.tournament_players =
          tournament.tournament_players.filter(
            player =>
            String(player.id) !==
            String(playerId)
          );
      }
      
      if (
        teamsByTournament &&
        Array.isArray(
          teamsByTournament[
            tournamentId
          ]
        )
      ) {
        teamsByTournament[
            tournamentId
          ] =
          teamsByTournament[
            tournamentId
          ].filter(
            team =>
            String(team.id) !==
            String(
              result.player?.team_id
            )
          );
      }
      
      tableCache = null;
      cachedTournamentId = null;
      
      if (
        tournament?.format ===
        "league"
      ) {
        await rebuildTableFromMatches();
        await renderTeams(
          "teamList"
        );
      } else {
        await renderTeams(
          "cupTeamsContainer"
        );
        await renderFullBracket();
      }
      
      showActionModal(
        result.message ||
        "Player removed successfully.",
        "success"
      );
      
    } catch (error) {
      console.error(
        "[removeTournamentPlayer]",
        error
      );
      
      showAlert(
        error.message ||
        "Failed to remove player."
      );
      
    } finally {
      hideLoader();
    }
  };
  
  confirmNo = () => {
    closeConfirmModal();
  };
}


function deleteTournamentInfo() {
  const tournament = getCurrentTournament();
  
  if (!tournament) {
    showAlert("Tournament not found.");
    return;
  }
  
  deleteTournament(tournament.id);
}

async function deleteTournament(id) {
  const tournament = myTournaments.find(
    t => String(t.id) === String(id)
  );

  const confirmed = await showConfirmModal(
    `Delete "${tournament?.name || "this tournament"}" permanently? This cannot be undone.`,
    "Yes",
    "No"
  );

  if (!confirmed) return;

  openAuthorizationModal(async key => {
    showLoader();

    try {
      await removeTournament(id, key);

      await renderTournamentList();

      showActionModal(
        "❌ Tournament Deleted",
        "delete"
      );
    } catch (err) {
      console.error("Failed to delete tournament:", err);
      throw err;
    } finally {
      hideLoader();
    }
  });
}

async function removeTournament(id, key) {
  const idStr = String(id).trim();

  try {
    const token = getToken();

    if (!token) {
      showAlert("You are not logged in.");
    }

    const res = await apiRequest(
      `${API}/tournaments/${encodeURIComponent(idStr)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: token,
          "X-Admin-Delete-Key": key
        }
      },
      () => removeTournament(id, key)
    );

    if (!res) {
      showAlert("No response from server.");
    }

    const responseText = await res.text();

    let result;

    try {
      result = JSON.parse(responseText);
    } catch {
      throw new Error(`Server returned invalid JSON. HTTP ${res.status}`);
    }

    if (!res.ok || !result.success) {
      showAlert(result.message || "Failed to delete tournament.");
    }

    myTournaments = myTournaments.filter(
      t => String(t.id) !== idStr
    );

    if (
      currentTournament &&
      String(currentTournament.id) === idStr
    ) {
      currentTournament = null;
    }

    return result;
  } catch (err) {
    console.error("Failed to delete tournament:", err);
    throw err;
  }
}


function showTournamentRulesModal(
  rules,
  requireAgreement = true
) {
  return new Promise(resolve => {
    const modal =
      document.getElementById(
        "tournamentRulesModal"
      );
    
    const content =
      document.getElementById(
        "tournamentRulesContent"
      );
    
    const agreeBtn =
      document.getElementById(
        "tournamentRulesAgreeBtn"
      );
    
    const declineBtn =
      document.getElementById(
        "tournamentRulesDeclineBtn"
      );
    
    const closeBtn =
      document.getElementById(
        "tournamentRulesCloseBtn"
      );
    
    content.innerHTML =
      formatTournamentRules(
        rules || "No rules provided."
      );
    content.scrollTop = 0;
    
    if (requireAgreement) {
      agreeBtn.style.display = "";
      declineBtn.style.display = "";
      closeBtn.style.display = "none";
      
      agreeBtn.disabled = true;
      declineBtn.disabled = true;
    } else {
      agreeBtn.style.display = "none";
      declineBtn.style.display = "none";
      closeBtn.style.display = "";
    }
    
    function checkScroll() {
      if (!requireAgreement) return;
      
      const atBottom =
        content.scrollTop +
        content.clientHeight >=
        content.scrollHeight - 5;
      
      agreeBtn.disabled = !atBottom;
      declineBtn.disabled = !atBottom;
    }
    
    content.addEventListener(
      "scroll",
      checkScroll
    );
    
    modal.style.display = "flex";
    
    checkScroll();
    
    function finish(result) {
      modal.style.display = "none";
      
      agreeBtn.onclick = null;
      declineBtn.onclick = null;
      closeBtn.onclick = null;
      
      content.removeEventListener(
        "scroll",
        checkScroll
      );
      
      resolve(result);
    }
    
    agreeBtn.onclick = () => {
      finish(true);
    };
    
    declineBtn.onclick = () => {
      finish(false);
    };
    
    closeBtn.onclick = () => {
      finish(false);
    };
  });
}

function searchTournamentRules() {
  const input =
    document.getElementById(
      "tournamentRulesSearch"
    );
  
  const content =
    document.getElementById(
      "tournamentRulesContent"
    );
  
  const query =
    input.value.trim().toLowerCase();
  
  content
    .querySelectorAll(
      ".rules-search-match"
    )
    .forEach(el => {
      el.replaceWith(
        document.createTextNode(
          el.textContent
        )
      );
    });
  
  if (!query) return;
  
  const walker =
    document.createTreeWalker(
      content,
      NodeFilter.SHOW_TEXT
    );
  
  let node;
  
  while (
    node = walker.nextNode()
  ) {
    const text =
      node.textContent.toLowerCase();
    
    const index =
      text.indexOf(query);
    
    if (index === -1) continue;
    
    const before =
      node.textContent.slice(
        0,
        index
      );
    
    const match =
      node.textContent.slice(
        index,
        index + query.length
      );
    
    const after =
      node.textContent.slice(
        index + query.length
      );
    
    const fragment =
      document.createDocumentFragment();
    
    if (before) {
      fragment.appendChild(
        document.createTextNode(
          before
        )
      );
    }
    
    const highlight =
      document.createElement("span");
    
    highlight.className =
      "rules-search-match";
    
    highlight.textContent =
      match;
    
    fragment.appendChild(
      highlight
    );
    
    if (after) {
      fragment.appendChild(
        document.createTextNode(
          after
        )
      );
    }
    
    node.parentNode.replaceChild(
      fragment,
      node
    );
    
    highlight.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
    
    break;
  }
}
document
  .getElementById(
    "tournamentRulesSearch"
  )
  .addEventListener(
    "input",
    searchTournamentRules
  );
async function handleCreateCompetition() {
  const name =
    document
    .getElementById("competitionNameInput")
    .value
    .trim();
  
  const rulesInput =
    document.getElementById(
      "competitionRulesInput"
    );
  
  const rules =
    rulesInput ?
    rulesInput.value.trim() :
    "";
  
  const registrationFeeInput =
    document.getElementById(
      "competitionRegistrationFeeInput"
    );
  
  const adminFeeInput =
    document.getElementById(
      "competitionAdminFeeInput"
    );
  
  const registrationFee =
    Number(registrationFeeInput.value);
  
  const adminFee =
    Number(adminFeeInput.value);
  
  const logoInput =
    document.getElementById(
      "competitionLogoInput"
    );
  
  if (!name) {
    showAlert("Enter competition name");
    return;
  }
  
  if (
    registrationFee < 0 ||
    adminFee < 0 ||
    !Number.isFinite(registrationFee) ||
    !Number.isFinite(adminFee)
  ) {
    showAlert("Enter valid competition fees.");
    return;
  }
  
  showLoader();
  
  try {
    let logo = null;
    
    if (
      logoInput &&
      logoInput.files &&
      logoInput.files.length > 0
    ) {
      logo = await fileToBase64(
        logoInput.files[0],
        1200
      );
    }
    
    if (editingCompetitionId) {
      const changes = {
        name,
        rules,
        registration_fee: registrationFee,
        admin_fee: adminFee
      };
      
      if (logo) {
        changes.logo = logo;
      }
      
      const updatedCompetition =
        await updateCompetition(
          editingCompetitionId,
          changes
        );
      
      const index =
        myCompetitions.findIndex(
          competition =>
          String(competition.id) ===
          String(editingCompetitionId)
        );
      
      if (index !== -1) {
        myCompetitions[index] =
          updatedCompetition;
      }
      
      editingCompetitionId = null;
      
      renderCompetitionList();
      
      document.getElementById(
        "competitionNameInput"
      ).value = "";
      
      if (rulesInput) {
        rulesInput.value = "";
      }
      
      registrationFeeInput.value = "0";
      adminFeeInput.value = "0";
      
      if (logoInput) {
        logoInput.value = "";
      }
      
      document.getElementById(
        "competitionLogoPreview"
      ).src = "images/default-tournament.png";
      
      closeCreateCompetitionModal();
      
      showAlert(
        "Competition updated successfully!"
      );
    } else {
      const result =
        await createCompetition({
          name,
          logo,
          rules,
          registration_fee: registrationFee,
          admin_fee: adminFee
        });
      
      myCompetitions.unshift(
        result.competition
      );
      
      renderCompetitionList();
      
      document.getElementById(
        "competitionNameInput"
      ).value = "";
      
      if (rulesInput) {
        rulesInput.value = "";
      }
      
      registrationFeeInput.value = "0";
      adminFeeInput.value = "0";
      
      if (logoInput) {
        logoInput.value = "";
      }
      
      document.getElementById(
        "competitionLogoPreview"
      ).src = "images/default-tournament.png";
      
      closeCreateCompetitionModal();
      
      showAlert(
        "Competition created successfully!"
      );
    }
  } catch (err) {
    showAlert(err.message);
  } finally {
    hideLoader();
  }
}

function editCompetition(id) {
  const competition =
    myCompetitions.find(
      c => String(c.id) === String(id)
    );
  
  if (!competition) {
    showAlert("Competition not found.");
    return;
  }
  
  editingCompetitionId = competition.id;
  
  const title =
    document.getElementById(
      "competitionModalTitle"
    );
  
  const submitBtn =
    document.getElementById(
      "competitionModalSubmitBtn"
    );
  
  const nameInput =
    document.getElementById(
      "competitionNameInput"
    );
  
  const logoInput =
    document.getElementById(
      "competitionLogoInput"
    );
  
  const logoPreview =
    document.getElementById(
      "competitionLogoPreview"
    );
  
  const rulesInput =
    document.getElementById(
      "competitionRulesInput"
    );
  
  const registrationFeeInput =
    document.getElementById(
      "competitionRegistrationFeeInput"
    );
  
  const adminFeeInput =
    document.getElementById(
      "competitionAdminFeeInput"
    );
  
  if (title) {
    title.textContent = "Edit Competition";
  }
  
  if (submitBtn) {
    submitBtn.textContent = "Save Changes";
  }
  
  if (nameInput) {
    nameInput.value =
      competition.name || "";
  }
  
  if (rulesInput) {
    rulesInput.value =
      competition.rules || "";
  }
  
  if (registrationFeeInput) {
    registrationFeeInput.value =
      competition.registration_fee ?? 0;
  }
  
  if (adminFeeInput) {
    adminFeeInput.value =
      competition.admin_fee ?? 0;
  }
  
  if (logoInput) {
    logoInput.value = "";
    logoInput.style.display = "block";
  }
  
  const rawLogo =
    competition.logo ||
    competition.competitionImage ||
    competition.logo_url;
  
  const logoUrl =
    typeof rawLogo === "object" &&
    rawLogo !== null ?
    (
      rawLogo.url ||
      rawLogo.src ||
      rawLogo.href ||
      ""
    ) :
    rawLogo;
  
  if (logoPreview) {
    logoPreview.src =
      logoUrl ||
      "images/default-tournament.png";
  }
  
  document.getElementById(
    "createCompetitionModal"
  ).style.display = "block";
}

function formatTournamentRules(rules) {
  const lines =
    rules
    .split("\n")
    .map(line => line.trim());
  
  let html = "";
  
  for (let i = 0; i < lines.length; i++) {
    const marker = lines[i];
    
    if (!marker) continue;
    
    const text =
      lines[i + 1] || "";
    
    if (marker === "[TITLE]") {
      html += `
        <h1 class="rules-title">
          ${escapeHtml(text)}
        </h1>
      `;
      i++;
      continue;
    }
    
    if (marker === "[SUBTITLE]") {
      html += `
        <h2 class="rules-subtitle">
          ${escapeHtml(text)}
        </h2>
      `;
      i++;
      continue;
    }
    
    if (marker === "[INTRO]") {
      html += `
        <p class="rules-intro">
          ${escapeHtml(text)}
        </p>
      `;
      i++;
      continue;
    }
    
    if (marker === "[SECTION]") {
      html += `
        <h2 class="rules-main-section">
          ${escapeHtml(text)}
        </h2>
      `;
      i++;
      continue;
    }
    
    if (marker === "[CODE]") {
      html += `
        <h4 class="rules-code-heading">
          ${escapeHtml(text)}
        </h4>
      `;
      i++;
      continue;
    }
    
    if (marker === "[TEXT]") {
      html += `
        <p class="rules-paragraph">
          ${escapeHtml(text)}
        </p>
      `;
      i++;
      continue;
    }
    
    if (marker === "[POINT]") {
      html += `
        <div class="rules-point">
          <span>•</span>
          <div>${escapeHtml(text)}</div>
        </div>
      `;
      i++;
      continue;
    }
    
    if (marker === "[NUMBER]") {
      html += `
        <div class="rules-number">
          ${escapeHtml(text)}
        </div>
      `;
      i++;
      continue;
    }
    
    if (marker === "[FINAL]") {
      html += `
        <p class="rules-final">
          ${escapeHtml(text)}
        </p>
      `;
      i++;
      continue;
    }
  }
  
  return html;
}





async function openFixtureSquads(match) {
  const modal = document.getElementById("fixtureSquadModal");
  const container = document.getElementById("fixtureSquadTeams");
  
  if (!modal || !container) {
    showAlert("Squad viewer is unavailable.");
    return;
  }
  
  const tournament = getCurrentTournament();
  
  if (!tournament) {
    showAlert("Tournament not found.");
    return;
  }
  
  const requestId = ++fixtureSquadRequestId;
  const tournamentId = tournament.id;
  
  container.innerHTML = "";
  
  const teams = [
  {
    id: match.home_team_id,
    name: match.home || "Home Team",
    logo: match.homeLogo,
    side: "Home"
  },
  {
    id: match.away_team_id,
    name: match.away || "Away Team",
    logo: match.awayLogo,
    side: "Away"
  }];
  
  modal.style.display = "flex";
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  
  teams.forEach(team => {
    container.appendChild(
      createFixtureSquadTeam(
        team,
        tournamentId,
        requestId
      )
    );
  });
}

function createFixtureSquadTeam(
  team,
  tournamentId,
  requestId
) {
  const section = document.createElement("div");
  section.className = "fixture-squad-team";
  
  const logo = document.createElement("div");
  logo.className = "fixture-squad-team-logo";
  
  if (team.logo) {
    const img = document.createElement("img");
    img.src = team.logo;
    img.alt = "";
    img.onerror = () => {
      logo.textContent = "⚽";
    };
    logo.appendChild(img);
  } else {
    logo.textContent = "⚽";
  }
  
  const info = document.createElement("div");
  info.className = "fixture-squad-team-info";
  
  const name = document.createElement("span");
  name.className = "fixture-squad-team-name";
  name.textContent = team.name;
  
  const label = document.createElement("span");
  label.className = "fixture-squad-team-label";
  label.textContent = `${team.side} team · Tap to view squad`;
  
  info.append(name, label);
  
  const chevron = document.createElement("span");
  chevron.className = "fixture-squad-chevron";
  chevron.textContent = "⌄";
  
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "fixture-squad-team-toggle";
  toggle.setAttribute("aria-expanded", "false");
  toggle.append(logo, info, chevron);
  
  const content = document.createElement("div");
  content.className = "fixture-squad-team-content";
  content.hidden = true;
  
  section.append(toggle, content);
  
  toggle.onclick = async () => {
    if (!content.hidden) {
      content.hidden = true;
      section.classList.remove("expanded");
      toggle.setAttribute("aria-expanded", "false");
      label.textContent = `${team.side} team · Tap to view squad`;
      return;
    }
    
    content.hidden = false;
    section.classList.add("expanded");
    toggle.setAttribute("aria-expanded", "true");
    label.textContent = `${team.side} team · Squad details`;
    
    if (content.dataset.loaded === "true") return;
    
    content.dataset.loaded = "true";
    
    if (!team.id) {
      content.appendChild(
        createSquadMessage("Team information is unavailable.", true)
      );
      return;
    }
    
    const loading = createSquadMessage(
      "Loading registered squad..."
    );
    
    content.appendChild(loading);
    
    try {
      const squad = await getTournamentTeamSquad(
        tournamentId,
        team.id
      );
      
      if (
        requestId !== fixtureSquadRequestId ||
        !section.isConnected
      ) {
        return;
      }
      
      loading.remove();
      
      if (!squad || !squad.image_url) {
        content.appendChild(
          createSquadMessage(
            "This player has not registered a squad."
          )
        );
        return;
      }
      
      const image = document.createElement("img");
      image.className = "fixture-squad-image";
      image.src = squad.image_url;
      image.alt = `${team.name} registered squad`;
      image.loading = "lazy";
      
      image.onerror = () => {
        image.remove();
        content.appendChild(
          createSquadMessage(
            "The squad image could not be loaded.",
            true
          )
        );
      };
      
      content.appendChild(image);
    } catch (err) {
      if (
        requestId !== fixtureSquadRequestId ||
        !section.isConnected
      ) {
        return;
      }
      
      loading.remove();
      content.dataset.loaded = "false";
      
      content.appendChild(
        createSquadMessage(
          err.message || "Failed to load the registered squad.",
          true
        )
      );
    }
  };
  
  return section;
}

function createSquadMessage(message, isError = false) {
  const element = document.createElement("div");
  
  element.className =
    `fixture-squad-message${isError ? " fixture-squad-error" : ""}`;
  
  element.textContent = message;
  
  return element;
}

function closeFixtureSquads() {
  const modal = document.getElementById("fixtureSquadModal");
  
  if (!modal) return;
  
  fixtureSquadRequestId++;
  modal.style.display = "none";
  modal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}



async function loadNotices() {
  const container =
    document.getElementById("noticeBoard");
  
  if (!container) return;
  
  container.innerHTML = `
    <div class="notice-loader">
      Loading notices...
    </div>
  `;
  
  try {
    const notices = await getNotices();
    
    await renderNotices(notices);
    
  } catch (err) {
    console.error("[loadNotices]", err);
    
    container.innerHTML = `
      <div class="notice-empty">
        Failed to load notices.
      </div>
    `;
  }
}





function setupNoticeDynamicHeight() {
  const slider = document.querySelector(".notice-slider");
  if (!slider) return;
  
  const cards = [...slider.querySelectorAll(".notice-card")];
  if (!cards.length) return;
  
  let heightTimer = null;
  let resizeFrame = null;
  
  const updateHeight = () => {
    const index = Math.max(
      0,
      Math.min(
        Math.round(slider.scrollLeft / slider.clientWidth),
        cards.length - 1
      )
    );
    
    const activeCard = cards[index];
    
    if (activeCard) {
      slider.style.height = `${activeCard.offsetHeight}px`;
    }
  };
  
  const scheduleHeightUpdate = (delay = 250) => {
    clearTimeout(heightTimer);
    
    heightTimer = setTimeout(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(updateHeight);
    }, delay);
  };
  
  slider.addEventListener("scroll", () => {
    scheduleHeightUpdate(350);
  }, { passive: true });
  
  slider.addEventListener("touchend", () => {
    scheduleHeightUpdate(500);
  }, { passive: true });
  
  slider.addEventListener("pointerup", () => {
    scheduleHeightUpdate(500);
  });
  
  const observer = new ResizeObserver(() => {
    scheduleHeightUpdate(100);
  });
  
  cards.forEach(card => observer.observe(card));
  
  slider.querySelectorAll("img").forEach(image => {
    image.addEventListener("load", () => scheduleHeightUpdate(100));
  });
  
  window.addEventListener("resize", () => scheduleHeightUpdate(100));
  
  scheduleHeightUpdate(0);
}



async function renderNotices(notices) {
  const container = document.getElementById("noticeBoard");
  const noticeSection = document.getElementById("noticeSection");

  if (!container) return;

  if (noticeSection) noticeSection.style.display = "";

  if (!Array.isArray(notices) || !notices.length) {
  if (noticeSection) noticeSection.style.display = "none";
  return;
}

  container.innerHTML = `
    <div class="notice-loader">Loading notices...</div>
  `;

  try {
    container.innerHTML = `
      <div class="notice-slider">
        ${notices.map((notice, index) => {
          const images = Array.isArray(notice.images)
            ? notice.images.filter(image => image?.url)
            : [];

          const date = notice.created_at
            ? new Date(notice.created_at).toLocaleString("en-NG", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
                hour12: true
              })
            : "";

          return `
            <article class="notice-card" data-notice-index="${index}">
              <div class="notice-flash">
                <div class="notice-flash-meta">
                  <span class="notice-category">
                    ${escapeHtml(String(notice.category || "General").toUpperCase())}
                  </span>

                  <span class="notice-date">
                    ${escapeHtml(date)}
                  </span>
                </div>

                <div class="notice-flash-title">
                  ${escapeHtml(notice.title || "Announcement")}
                </div>

                ${notice.content ? `
                  <div class="notice-flash-content">
                    ${escapeHtml(notice.content)}
                  </div>
                ` : ""}
              </div>

              ${images.length ? `
                <div class="notice-original-images">
                  ${images.map(image => `
                    <img
                      src="${escapeHtml(image.url)}"
                      alt="${escapeHtml(notice.title || "Notice image")}"
                      class="notice-original-image"
                      loading="lazy"
                      draggable="false"
                    >
                  `).join("")}
                </div>
              ` : ""}
            </article>
          `;
        }).join("")}
      </div>
    `;

    container.querySelectorAll(".notice-card").forEach((card, index) => {
      setupNoticeHoldToDelete(card, notices[index]);
    });

    setupNoticeInteraction();
    setupNoticeScrollTracking();
    setupNoticeDynamicHeight();
    startNoticeAutoScroll();

  } catch (err) {
    console.error("[renderNotices]", err);

    container.innerHTML = `
      <div class="notice-empty">
        ${escapeHtml(err.message || "Unable to load notices")}
      </div>
    `;
  }
}


function formatNoticeDate(timestamp) {
  if (!timestamp) return "";
  
  return new Date(timestamp).toLocaleString(
    "en-NG",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    }
  );
}


function setupNoticeDynamicHeight() {
  const slider = document.querySelector(".notice-slider");
  if (!slider) return;

  const cards = [...slider.querySelectorAll(".notice-card")];

  if (!cards.length) return;

  const updateHeight = () => {
    const index = Math.max(
      0,
      Math.min(
        Math.round(slider.scrollLeft / slider.clientWidth),
        cards.length - 1
      )
    );

    const activeCard = cards[index];

    if (activeCard) {
      slider.style.height = `${activeCard.offsetHeight}px`;
    }
  };

  let frame;

  slider.addEventListener("scroll", () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(updateHeight);
  }, { passive: true });

  const observer = new ResizeObserver(updateHeight);

  cards.forEach(card => observer.observe(card));

  slider.querySelectorAll("img").forEach(image => {
    image.addEventListener("load", updateHeight);
  });

  window.addEventListener("resize", updateHeight);

  requestAnimationFrame(updateHeight);
}






function startNoticeAutoScroll() {
  const slider = document.querySelector(".notice-slider");

  if (!slider) return;

  const cards = slider.querySelectorAll(".notice-card");

  if (cards.length <= 1) return;

  if (noticeScrollTimer) {
    clearInterval(noticeScrollTimer);
  }

  noticeScrollIndex = Math.max(
    0,
    Math.min(
      Math.round(slider.scrollLeft / slider.clientWidth),
      cards.length - 1
    )
  );

  if (noticeScrollIndex >= cards.length - 1) {
    noticeScrollDirection = -1;
  } else {
    noticeScrollDirection = 1;
  }

  noticeScrollTimer = setInterval(() => {
    if (slider.dataset.interacting === "true") return;

    if (noticeScrollIndex >= cards.length - 1) {
      noticeScrollDirection = -1;
    } else if (noticeScrollIndex <= 0) {
      noticeScrollDirection = 1;
    }

    noticeScrollIndex += noticeScrollDirection;

    slider.scrollTo({
      left: slider.clientWidth * noticeScrollIndex,
      behavior: "smooth"
    });
  }, 5000);
}

function setupNoticeInteraction() {
  const slider = document.querySelector(".notice-slider");

  if (!slider) return;

  slider.addEventListener("pointerdown", () => {
    slider.dataset.interacting = "true";

    if (noticeInteractionTimeout) {
      clearTimeout(noticeInteractionTimeout);
    }
  });

  slider.addEventListener("pointerup", () => {
    resumeNoticeAutoScroll(slider);
  });

  slider.addEventListener("pointercancel", () => {
    resumeNoticeAutoScroll(slider);
  });

  slider.addEventListener("pointerleave", () => {
    resumeNoticeAutoScroll(slider);
  });
}

function resumeNoticeAutoScroll(slider) {
  if (!slider) return;

  if (noticeInteractionTimeout) {
    clearTimeout(noticeInteractionTimeout);
  }

  noticeInteractionTimeout = setTimeout(() => {
    slider.dataset.interacting = "false";

    const cards = slider.querySelectorAll(".notice-card");

    if (!cards.length) return;

    noticeScrollIndex = Math.max(
      0,
      Math.min(
        Math.round(slider.scrollLeft / slider.clientWidth),
        cards.length - 1
      )
    );

    if (noticeScrollIndex === 0) {
      noticeScrollDirection = 1;
    } else if (noticeScrollIndex === cards.length - 1) {
      noticeScrollDirection = -1;
    }
  }, 1500);
}

function setupNoticeScrollTracking() {
  const slider = document.querySelector(".notice-slider");

  if (!slider) return;

  slider.addEventListener("scroll", () => {
    const width = slider.clientWidth;

    if (!width) return;

    const cards = slider.querySelectorAll(".notice-card");

    const index = Math.max(
      0,
      Math.min(
        Math.round(slider.scrollLeft / width),
        cards.length - 1
      )
    );

    noticeScrollIndex = index;
  }, { passive: true });
}

function setupNoticeHoldToDelete(element, notice) {
  if (getCurrentUser()?.role !== "admin") return;
  
  let holdTimer = null;
  let triggered = false;
  
  const startHold = () => {
    triggered = false;
    clearTimeout(holdTimer);
    
    holdTimer = setTimeout(() => {
      triggered = true;
      deleteNotice(notice.id);
    }, 800);
  };
  
  const cancelHold = () => {
    clearTimeout(holdTimer);
  };
  
  element.addEventListener("pointerdown", startHold);
  element.addEventListener("pointerup", cancelHold);
  element.addEventListener("pointerleave", cancelHold);
  element.addEventListener("pointercancel", cancelHold);
  
  element.addEventListener("contextmenu", e => {
    e.preventDefault();
  });
}



function openShareModal() {
  document.getElementById("shareTournamentModal").hidden = false;
}
function closeShareModal() {
  document.getElementById("shareTournamentModal").hidden = true;
}
async function shareTournament(section = "") {
  if (!currentCompetition?.public_slug || !currentTournament?.public_slug) {
    showAlert("Tournament sharing information is unavailable.");
    return;
  }

  const path = [
    currentCompetition.public_slug,
    currentTournament.public_slug,
    section
  ].filter(Boolean).map(encodeURIComponent).join("/");

  const shareUrl = `${window.location.origin}/${path}`;

  const sectionNames = {
    "": "Tournament",
    table: "League Table",
    fixtures: "Fixtures",
    stats: "Statistics"
  };

  const shareTitle = `${currentTournament.name} - ${sectionNames[section]}`;

  try {
    closeShareModal();

    if (navigator.share) {
      await navigator.share({
        title: shareTitle,
        text: `View ${shareTitle} on Galatico eSport.`,
        url: shareUrl
      });
    } else {
      await navigator.clipboard.writeText(shareUrl);
      showAlert("Share link copied successfully.");
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      console.error("Tournament sharing error:", error);
      showAlert("Unable to share tournament link.");
    }
  }
}
