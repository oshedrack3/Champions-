const API = "https://champions.oshedrack3.workers.dev";

async function apiRequest(url, options = {}, retryCallback = null) {
  
  const controller = new AbortController();
  
  const timeout = setTimeout(() => {
    controller.abort();
  }, 15000);
  
  
  try {
    
    const res = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    
    clearTimeout(timeout);
    
    return res;
    
    
  } catch (err) {
    
    clearTimeout(timeout);
    
    
    if (err.name === "AbortError") {
      
      hideLoader();
      
      showConfirmModal(
        "Network is taking too long. Do you want to retry again?",
        "Retry Again",
        "Cancel"
      );
      
      
      confirmYes = () => {
        
        closeConfirmModal();
        
        if (retryCallback) {
          retryCallback();
        }
        
      };
      
      
      confirmNo = () => {
        closeConfirmModal();
      };
      
      
      return null;
    }
    
    
    throw err;
  }
}


function getSession() {
  try {
    return JSON.parse(localStorage.getItem("session")) || null;
  } catch {
    return null;
  }
}

function getToken() {
  return getSession()?.token || null;
}

function getCurrentUser() {
  return getSession()?.user || null;
}

function isLoggedIn() {
  return !!getToken();
}

function saveSession(token, user) {
  localStorage.setItem(
    "session",
    JSON.stringify({
      token,
      user
    })
  );
}

function clearSession() {
  localStorage.removeItem("session");
  
  APP_MODE = "view";
  
  currentTournament = null;
  currentReviewMatch = null;
  currentReviewSubmission = null;
}
async function createGuestSession() {
  const res = await fetch(`${API}/auth/guest`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    }
  });
  
  const result = await res.json();
  
  if (!res.ok || !result.success || !result.token) {
    throw new Error(result.message || "Unable to create guest session.");
  }
  
  saveSession(result.token, result.user);
  
  switchAppMode();
  
  return true;
}

async function verifySession() {
  const session = getSession();
  const token = session?.token;

  window.APP_OFFLINE_MODE = false;

  if (!token) {
    APP_MODE = "view";

    try {
      return await createGuestSession();
    } catch (err) {
      console.error("Guest session creation failed:", err);
      return false;
    }
  }

  try {
    const res = await fetch(`${API}/auth/verify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ token })
    });

    const result = await res.json();

    if (!res.ok || !result.success) {
      clearSession();
      return await createGuestSession();
    }

    saveSession(token, result.user);

    switchAppMode();

    if (result.user.role === "player") {
      if (typeof hideAdminTools === "function") {
        hideAdminTools();
      }
    }

    return true;

  } catch (err) {
    console.warn("[Auth] Server verification unavailable:", err.message);

    if (!session?.user) {
      return false;
    }

    window.APP_OFFLINE_MODE = true;

    console.log("[Auth] Using previously stored session.");

    switchAppMode();

    return true;
  }
}

async function handleRegister() {
  const username = document.getElementById("registerUsername").value.trim();
  const email = document.getElementById("registerEmail").value.trim();
  const password = document.getElementById("registerPassword").value;
  const role = document.getElementById("registerRole").value;
  
  if (!username || !email || !password || !role) {
    showAlert("Please fill in all fields.");
    return;
  }
  
  showLoader();
  
  try {
    const res = await fetch(`${API}/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        username,
        email,
        password,
        role
      })
    });
    
    const result = await res.json();
    
    if (!res.ok || !result.success) {
      throw new Error(result.message || "Registration failed.");
    }
    
    showAlert("Account created successfully.");
    
    document.getElementById("registerUsername").value = "";
    document.getElementById("registerEmail").value = "";
    document.getElementById("registerPassword").value = "";
    document.getElementById("registerRole").selectedIndex = 0;
    
    showLogin();
    
  } catch (err) {
    showAlert(err.message);
  } finally {
    hideLoader();
  }
}

async function createTournament(data) {
  const token = getToken();
  
  const res = await fetch(`${API}/tournaments/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: token
    },
    body: JSON.stringify(data)
  });
  
  return await res.json();
}

async function getMyTournaments(
  competitionId
) {
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/tournaments/my?competition_id=${encodeURIComponent(competitionId)}`,
    {
      headers: {
        Authorization: token
      }
    },
    () =>
    getMyTournaments(
      competitionId
    )
  );
  
  if (!res) return [];
  
  const result =
    await res.json();
  
  if (
    !res.ok ||
    !result.success
  ) {
    throw new Error(
      result.message ||
      "Failed to load tournaments."
    );
  }
  
  return result.tournaments || [];
}


async function updateTournament(id, changes) {
  const token = getToken();
  
  const res = await fetch(`${API}/tournaments/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: token
    },
    body: JSON.stringify(changes)
  });
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(result.message || "Failed to update tournament.");
  }
  
  return result.tournament;
}


async function updateTournamentDetails(id, data) {
  const token = getToken();
  
  const res = await fetch(
    `${API}/tournaments/${id}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify(data)
    }
  );
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to update tournament details."
    );
  }
  
  return result.tournament;
}

async function uploadTeamLogo(tournamentId, teamId, teamName, logo) {
  const token = getToken();
  
  const res = await fetch(`${API}/tournaments/${tournamentId}/team-logo`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: token
    },
    body: JSON.stringify({
      teamId,
      teamName,
      logo
    })
  });
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(result.message || "Failed to upload logo.");
  }
  
  return result.image;
}
async function deleteTournamentFromFirebase(id) {
  const token = getToken();
  
  const res = await fetch(`${API}/tournaments/${id}`, {
    method: "DELETE",
    headers: {
      Authorization: token
    }
  });
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(result.message || "Failed to delete tournament.");
  }
  
  return result;
}

async function deleteTournamentFixtures(id) {
  
  const token = getToken();
  
  const res = await fetch(
    `${API}/tournaments/${id}/fixtures`,
    {
      method: "DELETE",
      headers: {
        Authorization: token
      }
    }
  );
  
  
  const result = await res.json();
  
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message || "Failed to delete fixtures."
    );
  }
  
  
  return result;
  
}

async function getTournamentRules(tournamentId) {
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/tournaments/${tournamentId}/rules`,
    {
      headers: {
        Authorization: token
      }
    },
    () =>
    getTournamentRules(
      tournamentId
    )
  );
  
  if (!res) return null;
  
  const result =
    await res.json();
  
  if (
    !res.ok ||
    !result.success
  ) {
    throw new Error(
      result.message ||
      "Failed to load tournament rules."
    );
  }
  
  return result;
}

async function acceptTournamentRules(
  tournamentId
) {
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/tournaments/${tournamentId}/rules/accept`,
    {
      method: "POST",
      headers: {
        Authorization: token
      }
    },
    () =>
    acceptTournamentRules(
      tournamentId
    )
  );
  
  if (!res) return null;
  
  const result =
    await res.json();
  
  if (
    !res.ok ||
    !result.success
  ) {
    throw new Error(
      result.message ||
      "Failed to accept tournament rules."
    );
  }
  
  return result;
}
async function respondToInvitation(tournamentId, action) {
  showLoader();
  
  try {
    const token = getToken();
    
    const res = await fetch(
      `${API}/tournaments/${tournamentId}/respond`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token
        },
        body: JSON.stringify({
          action
        })
      }
    );
    
    const result = await res.json();
    
    if (!res.ok || !result.success) {
      throw new Error(result.message);
    }
    
    myTournaments = await getMyTournaments();
    
    renderTournamentList();
    
    showActionModal(
      action === "accept" ?
      "Invitation accepted" :
      "Invitation declined",
      "success"
    );
    
  } catch (err) {
    showAlert(err.message || "Failed to respond to invitation");
  } finally {
    hideLoader();
  }
}
async function getTournament(id) {
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/tournaments/${id}`,
    {
      headers: {
        Authorization: token
      }
    },
    () => getTournament(id)
  );
  
  if (!res) return null;
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load tournament."
    );
  }
  
  return result.tournament;
}

async function getPublicTournament(competitionSlug, tournamentSlug) {
  const res = await apiRequest(
    `${API}/public/${encodeURIComponent(competitionSlug)}/${encodeURIComponent(tournamentSlug)}`,
    {},
    () => getPublicTournament(competitionSlug, tournamentSlug)
  );

  if (!res) return null;

  const result = await res.json();

  if (!res.ok || !result.success) {
    throw new Error(
      result.message || "Failed to load public tournament."
    );
  }

  return result;
}


async function getTeams(tournamentId) {
  if (!tournamentId) {
    throw new Error("Tournament ID is required.");
  }
  const token = getToken();
  if (!token) {
    throw new Error("You are not logged in.");
  }
  const res = await apiRequest(
    `${API}/tournaments/${encodeURIComponent(tournamentId)}/teams`,
    {
      method: "GET",
      headers: {
        Authorization: token
      }
    },
    () => getTeams(tournamentId)
  );
  if (!res) {
    throw new Error("No response from server.");
  }
  const result = await res.json();
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load teams."
    );
  }
  return result.teams || [];
}

async function getMatchSubmission(
  tournamentId,
  matchId,
  forceRefresh = false
) {
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/tournaments/${tournamentId}/matches/${matchId}/submission`,
    {
      headers: {
        Authorization: token
      }
    },
    () =>
    getMatchSubmission(
      tournamentId,
      matchId,
      forceRefresh
    )
  );
  
  if (!res) return null;
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load submission."
    );
  }
  
  return result.submission || null;
}
async function getMatchSubmissions(
  tournamentId,
  matchId,
  forceRefresh = false
) {
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/tournaments/${tournamentId}/matches/${matchId}/submissions`,
    {
      headers: {
        Authorization: token
      }
    },
    () =>
    getMatchSubmissions(
      tournamentId,
      matchId,
      forceRefresh
    )
  );
  
  if (!res) return [];
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load submissions."
    );
  }
  
  return result.submissions || [];
}

async function rebuildTournamentTable(tournamentId) {
  const token = getToken();
  const res = await fetch(
    `${API}/tournaments/${tournamentId}/table`,
    {
      method: "GET",
      headers: {
        Authorization: token
      }
    }
  );
  const result = await res.json();
  if (!res.ok || !result.success) {
    throw new Error(result.message || "Failed to rebuild table.");
  }
  return result.table;
}

async function reviewMatchSubmission(
  tournamentId,
  submissionId,
  action,
  rejectionReason = ""
) {
  const token = getToken();
  
  const res = await fetch(
    `${API}/tournaments/${tournamentId}/match-submission/${submissionId}/review`,
    {
      method: "PATCH",
      
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      
      body: JSON.stringify({
        status: action === "approved" ?
          "approved" : "rejected",
        rejection_reason: rejectionReason
      })
    }
  );
  
  const result =
    await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Review failed."
    );
  }
  
  return result;
}


async function invitePlayer(username) {
  const tournament = getCurrentTournament();
  
  if (!tournament) {
    showAlert("No tournament selected");
    return;
  }
  
  if (!username || !username.trim()) {
    showAlert("Enter a username");
    return;
  }
  
  showLoader();
  
  try {
    const token = getToken();
    
    const res = await fetch(
      `${API}/tournaments/${tournament.id}/invite`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token
        },
        body: JSON.stringify({
          username: username.trim()
        })
      }
    );
    
    const result = await res.json();
    
    if (!res.ok || !result.success) {
      throw new Error(result.message);
    }
    
    showActionModal("Invitation sent successfully", "success");
    
  } catch (err) {
    showAlert(err.message || "Failed to send invitation");
  } finally {
    hideLoader();
  }
}





async function refreshTournamentFromSSE() {
  
  if (tournamentRefreshRunning) {
    tournamentRefreshQueued = true;
    return;
  }
  
  tournamentRefreshRunning = true;
  
  try {
    await refreshCurrentTournament();
    
    renderFixtures();
    renderRecords();
    renderFormView();
    
    if (currentTournament.format === "league") {
      renderTable(currentTournament.table);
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

function startTournamentEvents(tournamentId) {
  
  if (tournamentEvents) {
    tournamentEvents.close();
    tournamentEvents = null;
  }
  
  tournamentEvents = new EventSource(
    `${API}/tournaments/${tournamentId}/events?token=${encodeURIComponent(getToken())}`
  );
  
  tournamentEvents.onopen = () => {
    console.log("Tournament SSE connected");
  };
  
  tournamentEvents.addEventListener(
    "tournament-update",
    async event => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type !== "TOURNAMENT_UPDATED") {
          return;
        }
        
        await refreshTournamentFromSSE();
        
      } catch (err) {
        console.error(
          "Tournament SSE update error:",
          err
        );
      }
    }
  );
  
  tournamentEvents.onerror = () => {
    console.log("Tournament SSE connection failed");
  };
}



async function handleNewNotification(
  notification
) {
  notifications.unshift(
    notification
  );
  
  await saveCachedData(
    "notifications",
    "",
    notifications
  );
  
  renderNotifications();
}
async function openNotification(id) {
  
  await fetch(
    `${API}/notifications/${id}/read`,
    {
      method: "PATCH",
      headers: {
        Authorization: getToken()
      }
    }
  );
  
  
  const item = notifications.find(
    n => n.id === id
  );
  
  
  if (item) {
    item.read = true;
  }
  
  
  renderNotifications();
  
}
async function createCompetition(data) {
  const token = getToken();
  
  const res = await fetch(`${API}/competitions/create`, {
    method: "POST",
    headers: {
      Authorization: token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(data)
  });
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(result.message);
  }
  
  return result;
}

async function getMyCompetitions() {
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/competitions/my`,
    {
      headers: {
        Authorization: token
      }
    },
    () => getMyCompetitions()
  );
  
  if (!res) return [];
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load competitions."
    );
  }
  
  return result.competitions || [];
}

async function getPublicCompetitions(forceRefresh = false) {
  if (!forceRefresh) {
    const cached = await getCachedData(
      "public-competitions"
    );
    
    if (cached) {
      return cached;
    }
  }
  
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/competitions/public`,
    {
      headers: {
        Authorization: token
      }
    },
    () => getPublicCompetitions(forceRefresh)
  );
  
  if (!res) return [];
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load public competitions."
    );
  }
  
  const competitions =
    result.competitions || [];
  
  await saveCachedData(
    "public-competitions",
    "",
    competitions
  );
  
  return competitions;
}

async function getHallOfFame() {
  let hallOfFame =
    await getCachedData(
      "hall-of-fame"
    );
  
  if (
    !hallOfFame ||
    typeof hallOfFame !== "object"
  ) {
    hallOfFame = {
      categories: []
    };
  }
  
  const cachedSync =
    await getCachedData(
      "hallOfFameSync"
    );
  
  const lastChangeId =
    cachedSync &&
    Number.isInteger(
      Number(
        cachedSync.lastChangeId
      )
    ) ?
    Number(
      cachedSync.lastChangeId
    ) :
    0;
  
  const token =
    getToken();
  
  if (!token) {
    return hallOfFame;
  }
  
  const res =
    await apiRequest(
      `${API}/hall-of-fame/sync?since=${lastChangeId}`,
      {
        method: "GET",
        headers: {
          Authorization: token
        }
      },
      getHallOfFame
    );
  
  if (!res) {
    return hallOfFame;
  }
  
  const result =
    await res.json();
  
  if (
    !res.ok ||
    !result.success
  ) {
    throw new Error(
      result.message ||
      "Failed to synchronize Hall of Fame."
    );
  }
  
  if (
    result.changed &&
    result.hallOfFame
  ) {
    hallOfFame =
      result.hallOfFame;
    
    await saveCachedData(
      "hall-of-fame",
      "",
      hallOfFame
    );
  }
  
  await saveCachedData(
    "hallOfFameSync",
    "",
    {
      lastChangeId: Number(
        result.lastChangeId ||
        lastChangeId
      )
    }
  );
  
  return hallOfFame;
}
async function saveHallOfFame() {
  if (!hallOfFameAdminData) {
    return;
  }
  
  try {
    showLoader();
    
    const token =
      getToken();
    
    const res =
      await apiRequest(
        `${API}/hall-of-fame`,
        {
          method: "PATCH",
          headers: {
            Authorization: token,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            categories: hallOfFameAdminData.categories
          })
        },
        saveHallOfFame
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
        "Failed to save Hall of Fame."
      );
    }
    
    hallOfFameAdminData =
      result.hallOfFame;
    
    await saveCachedData(
      "hall-of-fame",
      "",
      hallOfFameAdminData
    );
    
    if (
      result.changeId !== null &&
      result.changeId !== undefined
    ) {
      await saveCachedData(
        "hallOfFameSync",
        "",
        {
          lastChangeId: Number(
            result.changeId
          )
        }
      );
    }
    
    renderHallOfFame(
      hallOfFameAdminData
    );
    
    renderHallOfFameAdminEditor();
    
    alert(
      "Hall of Fame updated successfully."
    );
    
  } catch (error) {
    console.error(
      "Failed to save Hall of Fame:",
      error
    );
    
    alert(
      error.message ||
      "Failed to save Hall of Fame."
    );
    
  } finally {
    hideLoader();
  }
}

async function updateTeam(tournamentId, teamId, data) {
  const token = getToken();
  
  const res = await fetch(
    `${API}/tournaments/${tournamentId}/team/${teamId}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify(data)
    }
  );
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message || "Failed to update team"
    );
  }
  
  return result;
}
async function deleteMyAccount(password) {
  const token = getToken();
  
  const res = await fetch(`${API}/users/delete-my-account`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      Authorization: token
    },
    body: JSON.stringify({
      password
    })
  });
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message || "Failed to delete account."
    );
  }
  
  return result;
}

async function managerDeleteUser(uid, accessCode) {
  const res = await fetch(
    `${API}/users/manager-delete-user/${uid}`,
    {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        accessCode
      })
    }
  );
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message || "Failed to delete user."
    );
  }
  
  return result;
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
async function updateCompetition(id, data) {
  const token = getToken();
  
  const res = await fetch(
    `${API}/competitions/${id}`,
    {
      method: "PATCH",
      headers: {
        Authorization: token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(data)
    }
  );
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message || "Failed to update competition."
    );
  }
  
  return result.competition;
}
async function joinTournament(
  tournamentId
) {
  const token = getToken();
  if (!token) {
    showAlert(
      "You must be logged in to join."
    );
    return;
  }
  showLoader();
  try {
    const teamsRes =
      await apiRequest(
        `${API}/teams`,
        {
          method: "GET",
          headers: {
            Authorization: token
          }
        },
        () =>
        joinTournament(
          tournamentId
        )
      );
    if (!teamsRes) {
      throw new Error(
        "Failed to load your teams."
      );
    }
    const teamsResult =
      await teamsRes.json();
    if (
      !teamsRes.ok ||
      !teamsResult.success
    ) {
      throw new Error(
        teamsResult.message ||
        "Failed to load your teams."
      );
    }
    const teams =
      teamsResult.teams || [];
    if (!teams.length) {
      throw new Error(
        "You do not have any teams. Create a team first."
      );
    }
    hideLoader();
    const selectedTeamIds =
      await showTeamSelectionModal(
        teams
      );
    if (
      !Array.isArray(
        selectedTeamIds
      ) ||
      !selectedTeamIds.length
    ) {
      return;
    }
    showLoader();
    const res =
      await apiRequest(
        `${API}/tournaments/${encodeURIComponent(
          tournamentId
        )}/join`,
        {
          method: "POST",
          headers: {
            Authorization: token,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            team_ids: selectedTeamIds
          })
        },
        () =>
        joinTournament(
          tournamentId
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
        "Failed to join tournament."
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
      String(tournamentId)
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
    }
    showActionModal(
      "Successfully joined tournament",
      "success"
    );
  } catch (err) {
    console.error(
      "[joinTournament]",
      err
    );
    showAlert(
      err.message ||
      "Join failed"
    );
  } finally {
    hideLoader();
  }
}


async function handleJoinTournament() {
  const tournament =
    getCurrentTournament();
  
  if (!tournament?.id) {
    showAlert(
      "No tournament selected."
    );
    return;
  }
  
  await joinTournament(
    tournament.id
  );
}
async function getPublicTournaments(forceRefresh = false) {
  if (!forceRefresh) {
    const cached = await getCachedData(
      "public-tournaments"
    );
    
    if (cached) {
      return cached;
    }
  }
  
  showLoader();
  
  try {
    const token = getToken();
    
    const res = await apiRequest(
      `${API}/tournaments/public`,
      {
        method: "GET",
        headers: {
          Authorization: token
        }
      },
      () => getPublicTournaments(forceRefresh)
    );
    
    if (!res) return [];
    
    const result = await res.json();
    
    if (!res.ok || !result.success) {
      throw new Error(
        result.message ||
        "Failed to load public tournaments."
      );
    }
    
    const tournaments =
      result.tournaments || [];
    
    await saveCachedData(
      "public-tournaments",
      "",
      tournaments
    );
    
    return tournaments;
    
  } catch (err) {
    showAlert(
      err.message ||
      "Error loading tournaments"
    );
    
    return [];
    
  } finally {
    hideLoader();
  }
}


function urlBase64ToUint8Array(
  base64String
) {
  const padding =
    "=".repeat(
      (4 - (base64String.length % 4)) % 4
    );
  
  const base64 =
    (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  
  const rawData =
    atob(base64);
  
  return Uint8Array.from(
    [...rawData].map(
      char => char.charCodeAt(0)
    )
  );
}

async function updateSubmissionDeadline(
  tournamentId,
  fromRound,
  toRound,
  deadline,
  enabled
) {
  const token = getToken();
  
  const res = await apiRequest(
    `${API}/tournaments/${tournamentId}/submission-deadline`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify({
        fromRound,
        toRound,
        deadline,
        enabled
      })
    },
    () => updateSubmissionDeadline(
      tournamentId,
      fromRound,
      toRound,
      deadline,
      enabled
    )
  );
  
  if (!res) return null;
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to update submission deadline."
    );
  }
  
  return result.submissionDeadline;
}



async function getNotices(force = false) {
  const token =
    getToken();
  
  if (!token) {
    throw new Error(
      "Invalid session."
    );
  }
  
  if (
    !force &&
    Array.isArray(
      noticesMemoryCache
    )
  ) {
    return noticesMemoryCache;
  }
  
  let notices =
    Array.isArray(
      noticesMemoryCache
    ) ?
    noticesMemoryCache :
    await getCachedData(
      "notices"
    );
  
  if (!Array.isArray(notices)) {
    notices = [];
  }
  
  if (
    !force &&
    noticesSyncChecked
  ) {
    noticesMemoryCache =
      notices;
    
    return notices;
  }
  
  const cachedSync =
    await getCachedData(
      "noticesSync"
    );
  
  const lastChangeId =
    cachedSync &&
    Number.isInteger(
      Number(
        cachedSync.lastChangeId
      )
    ) ?
    Number(
      cachedSync.lastChangeId
    ) :
    0;
  
  const response =
    await apiRequest(
      `${API}/notices/sync?since=${lastChangeId}`,
      {
        method: "GET",
        headers: {
          Authorization: token
        }
      },
      getNotices
    );
  
  if (!response) {
    noticesMemoryCache =
      notices;
    
    return notices;
  }
  
  const data =
    await response.json();
  
  if (
    !response.ok ||
    !data.success
  ) {
    throw new Error(
      data.message ||
      "Failed to synchronize notices."
    );
  }
  
  const newNotices =
    Array.isArray(
      data.notices
    ) ?
    data.notices : [];
  
  const deleted =
    Array.isArray(
      data.deleted
    ) ?
    data.deleted : [];
  
  const noticeMap =
    new Map(
      notices.map(
        notice => [
          notice.id,
          notice
        ]
      )
    );
  
  for (
    const notice of newNotices
  ) {
    if (!notice?.id) continue;
    
    noticeMap.set(
      notice.id,
      notice
    );
  }
  
  for (
    const noticeId of deleted
  ) {
    noticeMap.delete(
      noticeId
    );
  }
  
  notices =
    Array.from(
      noticeMap.values()
    );
  
  notices =
    notices.filter(
      notice =>
      !notice.expires_at ||
      Number(
        notice.expires_at
      ) > Date.now()
    );
  
  notices.sort(
    (a, b) =>
    Number(
      b.created_at || 0
    ) -
    Number(
      a.created_at || 0
    )
  );
  
  await saveCachedData(
    "notices",
    "",
    notices
  );
  
  await saveCachedData(
    "noticesSync",
    "",
    {
      lastChangeId: Number(
        data.lastChangeId ??
        lastChangeId
      )
    }
  );
  
  noticesMemoryCache =
    notices;
  
  noticesSyncChecked =
    true;
  
  return notices;
}
async function createNotice() {
  const title =
    document
    .getElementById(
      "noticeTitle"
    )
    .value
    .trim();
  const category =
    document
    .getElementById(
      "noticeCategory"
    )
    .value;
  const content =
    document
    .getElementById(
      "noticeContent"
    )
    .value
    .trim();
  const files =
    Array.from(
      document
      .getElementById(
        "noticeImages"
      )
      .files || []
    );
  const published =
    document
    .getElementById(
      "noticePublished"
    )
    .checked;
  const noExpiry =
    document
    .getElementById(
      "noticeNoExpiry"
    )
    .checked;
  const expiryValue =
    document
    .getElementById(
      "noticeExpiresAt"
    )
    .value;
  if (!title) {
    showAlert(
      "Enter a notice title."
    );
    return;
  }
  if (!content) {
    showAlert(
      "Enter the notice content."
    );
    return;
  }
  let expiresAt = null;
  if (!noExpiry) {
    if (!expiryValue) {
      showAlert(
        "Select an expiry date."
      );
      return;
    }
    expiresAt =
      new Date(
        expiryValue
      ).getTime();
    if (
      !Number.isFinite(
        expiresAt
      ) ||
      expiresAt <= Date.now()
    ) {
      showAlert(
        "Expiry date must be in the future."
      );
      return;
    }
  }
  if (files.length > 10) {
    showAlert(
      "You can upload a maximum of 10 images."
    );
    return;
  }
  showLoader();
  try {
    const images = [];
    for (
      const file of files
    ) {
      const base64 =
        await fileToBase64(
          file,
          1200
        );
      images.push(
        base64
      );
    }
    const response =
      await apiRequest(
        `${API}/notices`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: getToken()
          },
          body: JSON.stringify({
            title,
            content,
            category,
            images,
            published,
            expiresAt
          })
        },
        createNotice
      );
    if (!response) {
      return;
    }
    const data =
      await response.json();
    if (
      !response.ok ||
      !data.success
    ) {
      throw new Error(
        data.message ||
        "Failed to create notice."
      );
    }
    let notices =
      Array.isArray(
        noticesMemoryCache
      ) ?
      noticesMemoryCache :
      await getCachedData(
        "notices"
      );
    if (!Array.isArray(notices)) {
      notices = [];
    }
    if (
      data.notice &&
      data.notice.published &&
      (
        !data.notice.expires_at ||
        Number(
          data.notice.expires_at
        ) > Date.now()
      )
    ) {
      const noticeMap =
        new Map(
          notices.map(
            notice => [
              String(notice.id),
              notice
            ]
          )
        );
      noticeMap.set(
        String(data.notice.id),
        data.notice
      );
      notices =
        Array.from(
          noticeMap.values()
        );
      notices =
        notices.filter(
          notice =>
          !notice.expires_at ||
          Number(
            notice.expires_at
          ) > Date.now()
        );
      notices.sort(
        (a, b) =>
        Number(
          b.created_at || 0
        ) -
        Number(
          a.created_at || 0
        )
      );
    }
    noticesMemoryCache =
      notices;
    await saveCachedData(
      "notices",
      "",
      notices
    );
    if (
      data.changeId !== null &&
      data.changeId !== undefined
    ) {
      await saveCachedData(
        "noticesSync",
        "",
        {
          lastChangeId: Number(
            data.changeId
          )
        }
      );
    }
    renderNotices(
      notices
    );
    closeNoticeBoardModal();
    showActionModal(
      "Notice published successfully.",
      "success"
    );
  } catch (err) {
    console.error(
      "[createNotice]",
      err
    );
    showAlert(
      err.message ||
      "Failed to create notice."
    );
  } finally {
    hideLoader();
  }
}
async function deleteNotice(noticeId) {
  if (!noticeId) {
    showAlert(
      "Invalid notice."
    );
    return;
  }
  const confirmed =
    await showConfirmModal(
      "Are you sure you want to delete this notice?",
      "Delete",
      "Cancel"
    );
  if (!confirmed) {
    return;
  }
  showLoader();
  try {
    const response =
      await apiRequest(
        `${API}/notices/${noticeId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: getToken()
          }
        },
        deleteNotice
      );
    if (!response) {
      return;
    }
    const data =
      await response.json();
    if (
      !response.ok ||
      !data.success
    ) {
      throw new Error(
        data.message ||
        "Failed to delete notice."
      );
    }
    let notices =
      Array.isArray(
        noticesMemoryCache
      ) ?
      noticesMemoryCache :
      await getCachedData(
        "notices"
      );
    if (!Array.isArray(notices)) {
      notices = [];
    }
    notices =
      notices.filter(
        notice =>
        String(notice.id) !==
        String(noticeId)
      );
    noticesMemoryCache =
      notices;
    await saveCachedData(
      "notices",
      "",
      notices
    );
    if (
      data.changeId !== null &&
      data.changeId !== undefined
    ) {
      await saveCachedData(
        "noticesSync",
        "",
        {
          lastChangeId: Number(
            data.changeId
          )
        }
      );
    }
    renderNotices(notices);
    showActionModal(
      "Notice deleted successfully.",
      "success"
    );
    return true;
  } catch (err) {
    console.error(
      "[deleteNotice]",
      err
    );
    showAlert(
      err.message ||
      "Failed to delete notice."
    );
    return false;
  } finally {
    hideLoader();
  }
}

async function handleRegister() {
  const username =
    document
    .getElementById("registerUsername")
    .value
    .trim();
  
  const email =
    document
    .getElementById("registerEmail")
    .value
    .trim();
  
  const phone =
    document
    .getElementById("registerPhone")
    .value
    .trim();
  
  const password =
    document
    .getElementById("registerPassword")
    .value;
  
  const role =
    document
    .getElementById("registerRole")
    .value;
  
  if (
    !username ||
    !email ||
    !phone ||
    !password ||
    !role
  ) {
    showAlert(
      "Please fill in all fields."
    );
    return;
  }
  
  showLoader();
  
  try {
    const res =
      await fetch(
        `${API}/auth/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            username,
            email,
            phone,
            password,
            role
          })
        }
      );
    
    console.log(
      "REGISTER HTTP STATUS:",
      res.status
    );
    
    console.log(
      "REGISTER HTTP OK:",
      res.ok
    );
    
    const responseText =
      await res.text();
    
    console.log(
      "REGISTER RAW RESPONSE:",
      responseText
    );
    
    let result;
    
    try {
      result =
        JSON.parse(
          responseText
        );
    } catch (parseError) {
      console.error(
        "REGISTER JSON PARSE ERROR:",
        parseError
      );
      
      throw new Error(
        `Server returned an invalid response (${res.status}).`
      );
    }
    
    console.log(
      "REGISTER JSON:",
      result
    );
    
    if (
      !res.ok ||
      !result.success
    ) {
      throw new Error(
        result.message ||
        `Registration failed (${res.status}).`
      );
    }
    
    showAlert(
      "Account created successfully."
    );
    
    document.getElementById(
      "registerUsername"
    ).value = "";
    
    document.getElementById(
      "registerEmail"
    ).value = "";
    
    document.getElementById(
      "registerPhone"
    ).value = "";
    
    document.getElementById(
      "registerPassword"
    ).value = "";
    
    document.getElementById(
      "registerRole"
    ).selectedIndex = 0;
    
    showLogin();
    
  } catch (err) {
    console.error(
      "Registration request failed:",
      err
    );
    
    showAlert(
      err.message ||
      "Failed to create account."
    );
    
  } finally {
    hideLoader();
  }
}


async function getTournamentMatches(tournamentId) {
  const token = getToken();
  
  const res = await fetch(
    `${API}/tournaments/${tournamentId}/matches`,
    {
      method: "GET",
      headers: {
        Authorization: token
      }
    }
  );
  
  const result = await res.json();
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load tournament matches."
    );
  }
  
  return result.matches || [];
}

async function updateMatch(matchId, updates) {
  const token = getToken();
  
  if (!token) {
    throw new Error("Not authenticated");
  }
  
  const response = await fetch(
    `/matches/${encodeURIComponent(matchId)}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(updates)
    }
  );
  
  const data = await response.json().catch(() => ({}));
  
  if (!response.ok) {
    throw new Error(
      data.message ||
      data.error ||
      "Failed to update match"
    );
  }
  
  return data;
}

async function getUserProfile() {
  const cachedProfile = await getCachedData("profile");
  
  let profile =
    cachedProfile && typeof cachedProfile === "object" ?
    cachedProfile :
    {
      username: "",
      phone: "",
      profile_pic: null,
      payout_account_name: "",
      payout_account_number: "",
      payout_bank_name: "",
      teams: []
    };
  
  const token = getToken();
  
  if (!token) {
    return profile;
  }
  
  const res = await apiRequest(
    `${API}/profile`,
    {
      method: "GET",
      headers: {
        Authorization: token
      }
    },
    getUserProfile
  );
  
  if (!res) {
    return profile;
  }
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message || "Failed to load profile."
    );
  }
  
  profile = {
    ...profile,
    ...(result.profile || {})
  };
  
  await saveCachedData("profile", "", profile);
  
  return profile;
}

async function previewProfileImage(event) {
  const file = event.target.files?.[0];
  
  const preview = document.getElementById(
    "updateProfileImagePreview"
  );
  
  const message = document.getElementById(
    "updateProfileMessage"
  );
  
  if (!file || !preview) {
    return;
  }
  
  selectedProfileImage = null;
  
  if (!file.type.startsWith("image/")) {
    event.target.value = "";
    
    if (message) {
      message.textContent = "Please select a valid image.";
      message.style.display = "block";
    }
    
    return;
  }
  
  if (file.size > 10 * 1024 * 1024) {
    event.target.value = "";
    
    if (message) {
      message.textContent = "Original image must not exceed 10MB.";
      message.style.display = "block";
    }
    
    return;
  }
  
  preview.hidden = true;
  
  if (message) {
    message.style.display = "none";
    message.textContent = "";
  }
  
  try {
    const compressedImage = await fileToBase64(file);
    
    selectedProfileImage = compressedImage;
    preview.src = compressedImage;
    preview.hidden = false;
    
  } catch (error) {
    selectedProfileImage = null;
    event.target.value = "";
    
    if (message) {
      message.textContent =
        error.message || "Unable to process image.";
      
      message.style.display = "block";
    }
  }
}

async function openProfileModal() {
  goBackHome()
  leaveHome()
  bindNotificationToggle();
  loadAdminSquadRequestsSection();
  const modal =
    document.getElementById(
      "profileModal"
    );
  if (!modal)
    return;
  modal.classList.add("active");
  modal.setAttribute(
    "aria-hidden",
    "false"
  );
  try {
    const profile =
      await getUserProfile();
    loadPasskeyStatus();
    renderUserProfile(profile);
    renderProfilePageSquad();
    loadProfileBadges();
    
  } catch (error) {
    console.error(
      "Failed to load profile:",
      error
    );
  }
}

async function loadProfileBadges() {
  const list = document.getElementById("profileBadgesList");
  const count = document.getElementById("profileBadgesCount");
  if (!list || !count) return;
  list.replaceChildren();
  const loading = document.createElement("div");
  loading.className = "profile-page-badges-loading";
  loading.textContent = "Loading your badges...";
  list.appendChild(loading);
  try {
    const token = getToken();
    if (!token) {
      throw new Error("Please sign in to view your badges.");
    }
    const response = await apiRequest(
      `${API}/badges`,
      {
        method: "GET",
        headers: {
          Authorization: token
        }
      }
    );
    const result = await response.json();
    if (!response.ok || result.success === false) {
      throw new Error(
        result.message || "Unable to load your badges."
      );
    }
    const badges = Array.isArray(result.badges) ?
      result.badges : [];
    count.textContent = `${badges.length} Earned`;
    list.replaceChildren();
    if (badges.length === 0) {
      const empty = document.createElement("div");
      empty.className = "profile-page-badges-empty";
      empty.textContent =
        "No badges earned yet. Play official matches and compete in tournaments to unlock achievements.";
      list.appendChild(empty);
      return;
    }
    badges.forEach((badge) => {
      const tier = [
          "bronze",
          "silver",
          "gold",
          "special"
        ].includes(String(badge.tier || "").toLowerCase()) ?
        String(badge.tier).toLowerCase() :
        "bronze";
      const card = document.createElement("article");
      card.className =
        `profile-page-badge-card badge-${tier}`;
      const icon = document.createElement("div");
      icon.className = "profile-page-badge-icon";
      icon.textContent = badge.icon || "🏆";
      icon.setAttribute("aria-hidden", "true");
      const name = document.createElement("h4");
      name.className = "profile-page-badge-name";
      name.textContent = badge.name || "Achievement";
      const description = document.createElement("p");
      description.className =
        "profile-page-badge-description";
      description.textContent =
        badge.description || "Galatico achievement unlocked.";
      const tierLabel = document.createElement("span");
      tierLabel.className =
        `profile-page-badge-tier tier-${tier}`;
      tierLabel.textContent = tier;
      card.append(
        icon,
        name,
        description,
        tierLabel
      );
      list.appendChild(card);
    });
  } catch (error) {
    console.error("Failed to load profile badges:", error);
    list.replaceChildren();
    const errorMessage = document.createElement("div");
    errorMessage.className = "profile-page-badges-error";
    errorMessage.textContent =
      error.message || "Unable to load your badges. Please try again.";
    list.appendChild(errorMessage);
    count.textContent = "Unavailable";
  }
}
async function openUpdateProfile() {
  const modal = document.getElementById("updateProfileModal");
  
  if (!modal) {
    return;
  }
  
  const usernameInput = document.getElementById("updateProfileUsername");
  const phoneInput = document.getElementById("updateProfilePhone");
  const bankNameInput = document.getElementById("updateProfileBankName");
  const accountNameInput = document.getElementById("updateProfileAccountName");
  const accountNumberInput = document.getElementById("updateProfileAccountNumber");
  const imageInput = document.getElementById("updateProfileImageInput");
  const imagePreview = document.getElementById("updateProfileImagePreview");
  const message = document.getElementById("updateProfileMessage");
  
  selectedProfileImage = null;
  
  if (imageInput) {
    imageInput.value = "";
  }
  
  const cachedProfile = await getCachedData("profile");
  
  let profile =
    cachedProfile && typeof cachedProfile === "object" ?
    cachedProfile : {};
  
  if (usernameInput) {
    usernameInput.value = profile.username || "";
  }
  
  if (phoneInput) {
    phoneInput.value = profile.phone || "";
  }
  
  if (bankNameInput) {
    bankNameInput.value = profile.payout_bank_name || "";
  }
  
  if (accountNameInput) {
    accountNameInput.value = profile.payout_account_name || "";
  }
  
  if (accountNumberInput) {
    accountNumberInput.value = profile.payout_account_number || "";
  }
  
  if (imagePreview) {
    imagePreview.src = profile.profile_pic || "";
    imagePreview.hidden = !profile.profile_pic;
  }
  
  if (message) {
    message.style.display = "none";
    message.textContent = "";
    message.className = "update-profile-status";
  }
  
  modal.style.display = "flex";
  modal.setAttribute("aria-hidden", "false");
  
  loadProfileSquad();
  
  setTimeout(() => {
    usernameInput?.focus();
  }, 50);
  
  if (!getToken()) {
    return;
  }
  
  try {
    const latestProfile = await getUserProfile();
    
    profile = latestProfile || profile;
    
    if (usernameInput) {
      usernameInput.value = profile.username || "";
    }
    
    if (phoneInput) {
      phoneInput.value = profile.phone || "";
    }
    
    if (bankNameInput) {
      bankNameInput.value = profile.payout_bank_name || "";
    }
    
    if (accountNameInput) {
      accountNameInput.value = profile.payout_account_name || "";
    }
    
    if (accountNumberInput) {
      accountNumberInput.value = profile.payout_account_number || "";
    }
    
    if (imagePreview && !selectedProfileImage) {
      imagePreview.src = profile.profile_pic || "";
      imagePreview.hidden = !profile.profile_pic;
    }
    
  } catch (error) {
    console.error("Failed to refresh profile:", error);
  }
}

function formatSquadRequestDate(value) {
  if (!value) return "Date unavailable";
  
  const date = new Date(
    typeof value === "number" || /^\d+$/.test(String(value)) ?
    Number(value) :
    value
  );
  
  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }
  
  return date.toLocaleString();
}

function createSquadImage(url, label) {
  const image = document.createElement("img");
  
  image.src = url || "";
  image.alt = label;
  image.loading = "lazy";
  image.className = "admin-squad-request-image";
  
  if (!url) {
    image.hidden = true;
  }
  
  return image;
}

async function loadAdminSquadRequestsSection() {
  const section = document.getElementById(
    "adminSquadRequestsSection"
  );
  
  if (!section) return;
  
  const user = getCurrentUser();
  
  if (user?.role !== "admin") {
    section.hidden = true;
    return;
  }
  
  section.hidden = false;
  
  const list = document.getElementById(
    "adminSquadRequestsList"
  );
  
  const count = document.getElementById(
    "adminSquadRequestsCount"
  );
  
  if (!list || !count) return;
  
  list.textContent = "Loading requests...";
  
  try {
    const requests = await getAdminSquadChangeRequests();
    
    if (!Array.isArray(requests)) {
      throw new Error("Unable to retrieve squad change requests.");
    }
    
    count.textContent = `${requests.length} Pending`;
    
    list.replaceChildren();
    
    if (!requests.length) {
      list.textContent = "No pending squad change requests.";
      return;
    }
    
    requests.forEach(request => {
      const card = document.createElement("div");
      card.className = "admin-squad-request-card";
      
      const heading = document.createElement("h3");
      heading.textContent = request.username || "Unknown player";
      
      const date = document.createElement("p");
      date.textContent = `Submitted: ${formatSquadRequestDate(request.created_at)}`;
      
      const images = document.createElement("div");
      images.className = "admin-squad-request-images";
      
      const currentWrapper = document.createElement("div");
      currentWrapper.className = "admin-squad-image-wrapper";
      
      const currentLabel = document.createElement("p");
      currentLabel.textContent = "Current squad";
      
      currentWrapper.append(
        currentLabel,
        createSquadImage(
          request.current_image_url,
          "Current registered squad"
        )
      );
      
      const requestedWrapper = document.createElement("div");
      requestedWrapper.className = "admin-squad-image-wrapper";
      
      const requestedLabel = document.createElement("p");
      requestedLabel.textContent = "Requested squad";
      
      requestedWrapper.append(
        requestedLabel,
        createSquadImage(
          request.image_url,
          "Requested new squad"
        )
      );
      
      images.append(currentWrapper, requestedWrapper);
      
      const actions = document.createElement("div");
      actions.className = "admin-squad-request-actions";
      
      const approveButton = document.createElement("button");
      approveButton.type = "button";
      approveButton.textContent = "Approve";
      approveButton.className = "approve-squad-request";
      
      const rejectButton = document.createElement("button");
      rejectButton.type = "button";
      rejectButton.textContent = "Reject";
      rejectButton.className = "reject-squad-request";
      
      const handleReview = async (
        decision,
        rejectionReason = null
      ) => {
        approveButton.disabled = true;
        rejectButton.disabled = true;
        
        try {
          const result = await reviewSquadChangeRequest(
            request.id,
            decision,
            rejectionReason
          );
          
          if (!result) {
            throw new Error("Unable to complete the review.");
          }
          
          showAlert(
            "Success",
            result.message || "Request reviewed successfully."
          );
          
          await loadAdminSquadRequestsSection();
        } catch (error) {
          console.error("Squad request review failed:", error);
          
          showAlert(
            "Error",
            error.message || "Unable to review this request."
          );
          
          approveButton.disabled = false;
          rejectButton.disabled = false;
        }
      };
      
      approveButton.addEventListener("click", async () => {
        const confirmed = await showConfirmModal(
          `Approve ${request.username}'s squad change?`,
          "Approve",
          "Cancel"
        );
        
        if (!confirmed) return;
        
        handleReview("approve");
      });
      
      rejectButton.addEventListener("click", async () => {
        const confirmed = await showConfirmModal(
          `Reject ${request.username}'s squad change?`,
          "Reject",
          "Cancel"
        );
        
        if (!confirmed) return;
        
        handleReview("reject");
      });
      
      actions.append(approveButton, rejectButton);
      
      card.append(
        heading,
        date,
        images,
        actions
      );
      
      list.appendChild(card);
    });
  } catch (error) {
    console.error("Failed to load squad requests:", error);
    
    count.textContent = "Unavailable";
    list.textContent = "Unable to load squad change requests.";
    
    showAlert(
      "Error",
      error.message || "Unable to load squad change requests."
    );
  }
}

function closeUpdateProfile() {
  const modal =
    document.getElementById(
      "updateProfileModal"
    );
  if (!modal) {
    return;
  }
  modal.style.display =
    "none";
  modal.setAttribute(
    "aria-hidden",
    "true"
  );
}

async function saveUpdatedProfile() {
  const usernameInput = document.getElementById("updateProfileUsername");
  const phoneInput = document.getElementById("updateProfilePhone");
  const bankNameInput = document.getElementById("updateProfileBankName");
  const accountNameInput = document.getElementById("updateProfileAccountName");
  const accountNumberInput = document.getElementById("updateProfileAccountNumber");
  const saveButton = document.getElementById("saveProfileBtn");
  const message = document.getElementById("updateProfileMessage");
  
  if (
    !usernameInput ||
    !phoneInput ||
    !bankNameInput ||
    !accountNameInput ||
    !accountNumberInput ||
    !saveButton
  ) {
    return;
  }
  
  const username = usernameInput.value.trim();
  const phone = phoneInput.value.trim();
  const payoutBankName = bankNameInput.value.trim();
  const payoutAccountName = accountNameInput.value.trim();
  const payoutAccountNumber = accountNumberInput.value.trim();
  
  const cachedProfile = await getCachedData("profile");
  
  const currentProfile =
    cachedProfile && typeof cachedProfile === "object" ?
    cachedProfile : {};
  
  const currentUsername = String(currentProfile.username || "").trim();
  const currentPhone = String(currentProfile.phone || "").trim();
  const currentBankName = String(currentProfile.payout_bank_name || "").trim();
  const currentAccountName = String(currentProfile.payout_account_name || "").trim();
  const currentAccountNumber = String(currentProfile.payout_account_number || "").trim();
  
  function showProfileMessage(text, type = "error") {
    if (!message) {
      return;
    }
    
    message.textContent = text;
    message.className =
      type === "success" ?
      "update-profile-status update-profile-status-success" :
      "update-profile-status update-profile-status-error";
    
    message.style.display = "block";
  }
  
  if (!username) {
    showProfileMessage("Username is required.");
    usernameInput.focus();
    return;
  }
  
  if (
    payoutAccountNumber &&
    !/^\d{10}$/.test(payoutAccountNumber)
  ) {
    showProfileMessage("Bank account number must contain exactly 10 digits.");
    accountNumberInput.focus();
    return;
  }
  
  if (
    payoutBankName.length > 100 ||
    payoutAccountName.length > 100 ||
    payoutAccountNumber.length > 100
  ) {
    showProfileMessage("Bank details cannot exceed 100 characters.");
    return;
  }
  
  const updates = {};
  
  if (username !== currentUsername) {
    updates.username = username;
  }
  
  if (phone !== currentPhone) {
    updates.phone = phone;
  }
  
  if (payoutBankName !== currentBankName) {
    updates.payout_bank_name = payoutBankName;
  }
  
  if (payoutAccountName !== currentAccountName) {
    updates.payout_account_name = payoutAccountName;
  }
  
  if (payoutAccountNumber !== currentAccountNumber) {
    updates.payout_account_number = payoutAccountNumber;
  }
  
  if (selectedProfileImage) {
    updates.image = selectedProfileImage;
  }
  
  if (!Object.keys(updates).length) {
    closeUpdateProfile();
    return;
  }
  
  const token = getToken();
  
  if (!token) {
    showProfileMessage("Please log in again.");
    return;
  }
  
  saveButton.disabled = true;
  saveButton.textContent = "Saving...";
  
  if (message) {
    message.style.display = "none";
    message.textContent = "";
    message.className = "update-profile-status";
  }
  
  try {
    const res = await apiRequest(
      `${API}/profile`,
      {
        method: "PUT",
        headers: {
          Authorization: token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(updates)
      },
      saveUpdatedProfile
    );
    
    if (!res) {
      return;
    }
    
    const result = await res.json();
    
    if (!res.ok || !result.success) {
      throw new Error(
        result.message || "Failed to update profile."
      );
    }
    
    const profile = {
      ...currentProfile,
      ...updates,
      ...(result.profile || {})
    };
    
    delete profile.image;
    
    await saveCachedData("profile", "", profile);
    
    selectedProfileImage = null;
    
    const imageInput = document.getElementById(
      "updateProfileImageInput"
    );
    
    if (imageInput) {
      imageInput.value = "";
    }
    
    renderUserProfile(profile);
    
    showProfileMessage(
      "Profile updated successfully.",
      "success"
    );
    
    setTimeout(() => {
      closeUpdateProfile();
    }, 700);
    
  } catch (error) {
    console.error("Failed to update profile:", error);
    
    showProfileMessage(
      error.message || "Failed to update profile."
    );
    
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save Changes";
  }
}


function renderUserProfile(profile) {
  const usernameElement = document.getElementById("profileUsername");
  const phoneElement = document.getElementById("profilePhone");
  const avatar = document.getElementById("profilePageAvatar");
  const avatarPlaceholder = document.getElementById("profilePageAvatarPlaceholder");
  const bankNameElement = document.getElementById("profileBankName");
  const accountNameElement = document.getElementById("profileBankAccountName");
  const accountNumberElement = document.getElementById("profileBankAccountNumber");
  const bankStatusElement = document.getElementById("profileBankStatus");
  const bankMessageElement = document.getElementById("profileBankMessage");
  const teamsElement = document.getElementById("profileTeams");
  const emptyElement = document.getElementById("profileTeamsEmpty");
  
  if (!usernameElement || !phoneElement || !teamsElement || !emptyElement) {
    return;
  }
  
  usernameElement.textContent = profile?.username || "Username";
  
  phoneElement.textContent = profile?.phone ?
    ` ${profile.phone}` :
    "WhatsApp number not added";
  
  if (avatar && avatarPlaceholder) {
    if (profile?.profile_pic) {
      avatar.src = profile.profile_pic;
      avatar.hidden = false;
      avatarPlaceholder.hidden = true;
      
      avatar.onerror = () => {
        avatar.hidden = true;
        avatarPlaceholder.hidden = false;
      };
    } else {
      avatar.removeAttribute("src");
      avatar.hidden = true;
      avatarPlaceholder.hidden = false;
    }
  }
  
  const bankName = String(profile?.payout_bank_name || "").trim();
  const accountName = String(profile?.payout_account_name || "").trim();
  const accountNumber = String(profile?.payout_account_number || "").trim();
  
  if (bankNameElement) {
    bankNameElement.textContent = bankName || "Not added";
  }
  
  if (accountNameElement) {
    accountNameElement.textContent = accountName || "Not added";
  }
  
  if (accountNumberElement) {
    accountNumberElement.textContent = accountNumber ?
      `******${accountNumber.slice(-4)}` :
      "Not added";
  }
  
  const bankDetailsComplete = Boolean(
    bankName && accountName && /^\d{10}$/.test(accountNumber)
  );
  
  if (bankStatusElement) {
    bankStatusElement.textContent = bankDetailsComplete ?
      "Complete" :
      "Incomplete";
    
    bankStatusElement.classList.toggle(
      "complete",
      bankDetailsComplete
    );
    
    bankStatusElement.classList.toggle(
      "incomplete",
      !bankDetailsComplete
    );
  }
  
  if (bankMessageElement) {
    bankMessageElement.textContent = bankDetailsComplete ?
      "Your prize payout details are saved." :
      "Add your bank name, account name, and 10-digit account number to receive tournament prize payments.";
  }
  
  teamsElement.replaceChildren();
  
  const teams = Array.isArray(profile?.teams) ? profile.teams : [];
  
  if (!teams.length) {
    emptyElement.hidden = false;
    return;
  }
  
  emptyElement.hidden = true;
  
  teams.forEach(team => {
    const teamElement = document.createElement("div");
    teamElement.className = "profile-page-team-card";
    
    const logoContainer = document.createElement("div");
    logoContainer.className = "profile-page-team-logo";
    
    if (team.logo) {
      const image = document.createElement("img");
      image.src = team.logo;
      image.alt = "";
      image.loading = "lazy";
      logoContainer.appendChild(image);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "profile-page-team-logo-placeholder";
      logoContainer.appendChild(placeholder);
    }
    
    const nameElement = document.createElement("div");
    nameElement.className = "profile-page-team-name";
    nameElement.textContent = team.name || "Unnamed Team";
    
    teamElement.append(logoContainer, nameElement);
    teamsElement.appendChild(teamElement);
  });
}


async function renderProfilePageSquad() {
  const container = document.getElementById(
    "profilePageSquadContent"
  );
  if (!container) return;
  container.className = "profile-page-squad-loading";
  container.textContent = "Loading squad information...";
  try {
    const result = await getMySquad();
    container.replaceChildren();
    container.className = "";
    if (!result?.success || !result.squad) {
      const empty = document.createElement("div");
      empty.className = "profile-page-squad-empty";
      empty.textContent = result?.message ||
        "You have not registered a squad yet.";
      container.appendChild(empty);
      return;
    }
    const squad = result.squad;
    const card = document.createElement("div");
    card.className = "profile-page-squad-card";
    const imageUrl =
      squad.image_url ||
      squad.logo_url ||
      squad.image ||
      squad.logo ||
      "";
    if (imageUrl) {
      const image = document.createElement("img");
      image.className = "profile-page-squad-image";
      image.src = imageUrl;
      image.alt = `${squad.name || "Registered"} squad`;
      image.loading = "lazy";
      image.onerror = () => image.remove();
      card.appendChild(image);
    }
    const info = document.createElement("div");
    info.className = "profile-page-squad-info";
    const name = document.createElement("h4");
    name.className = "profile-page-squad-name";
    name.textContent =
      squad.name ||
      squad.squad_name ||
      "Registered Squad";
    const status = document.createElement("span");
    status.className = "profile-page-squad-status";
    status.textContent =
      squad.status ||
      "Registered";
    const message = document.createElement("p");
    message.className = "profile-page-squad-message";
    message.textContent =
      "This is your currently registered squad.";
    info.append(name, status, message);
    card.appendChild(info);
    container.appendChild(card);
  } catch (error) {
    container.replaceChildren();
    container.className = "";
    const message = document.createElement("div");
    message.className = "profile-page-squad-empty";
    message.textContent =
      "Unable to load your squad. Please try again later.";
    container.appendChild(message);
    console.error(
      "Failed to render profile squad:",
      error
    );
  }
}

async function loadProfileSquad() {
  const status =
    document.getElementById(
      "profileSquadStatus"
    );
  const image =
    document.getElementById(
      "profileSquadImage"
    );
  const eligibility =
    document.getElementById(
      "profileSquadEligibility"
    );
  const uploadSection =
    document.getElementById(
      "profileSquadUploadSection"
    );
  const submitButton =
    document.getElementById(
      "profileSquadSubmitBtn"
    );
  if (
    !status ||
    !image ||
    !eligibility ||
    !uploadSection
  ) {
    return;
  }
  status.textContent =
    "Loading squad information...";
  image.style.display = "none";
  eligibility.textContent = "";
  uploadSection.style.display = "none";
  try {
    const result = await getMySquad();
    if (!result) {
      status.textContent =
        "Unable to load squad information. Please try again.";
      return;
    }
    const squad = result.squad;
    const pendingRequest =
      result.pendingRequest;
    const changeEligibility =
      result.eligibility;
    if (!squad) {
      status.textContent =
        "You have not registered a squad yet.";
      uploadSection.style.display =
        "block";
      if (submitButton) {
        submitButton.textContent =
          "Register Squad";
        submitButton.disabled = false;
      }
      return;
    }
    status.textContent =
      "Your squad is registered.";
    image.src = squad.image_url;
    image.style.display = "block";
    if (pendingRequest) {
      eligibility.textContent =
        "Your squad change request is awaiting admin review.";
      uploadSection.style.display =
        "none";
      return;
    }
    if (
      changeEligibility?.eligible
    ) {
      eligibility.textContent =
        "You are eligible to request a squad change.";
      uploadSection.style.display =
        "block";
      if (submitButton) {
        submitButton.textContent =
          "Request Squad Change";
        submitButton.disabled = false;
      }
      return;
    }
    if (
      changeEligibility?.reason ===
      "cooldown"
    ) {
      const nextDate =
        new Date(
          changeEligibility.nextEligibleAt
        ).toLocaleDateString();
      eligibility.textContent =
        `You can request a squad change from ${nextDate}.`;
      uploadSection.style.display =
        "none";
      return;
    }
    eligibility.textContent =
      "Squad change is currently unavailable.";
  } catch (error) {
    console.error(
      "Failed to load profile squad:",
      error
    );
    status.textContent =
      error.message ||
      "Failed to load squad information.";
  }
}

async function submitProfileSquad() {
  const input =
    document.getElementById(
      "profileSquadImageInput"
    );
  const button =
    document.getElementById(
      "profileSquadSubmitBtn"
    );
  if (!input || !button) {
    return;
  }
  const file =
    input.files?.[0];
  if (!file) {
    showAlert(
      "Please select a squad screenshot."
    );
    return;
  }
  if (!file.type.startsWith("image/")) {
    showAlert(
      "Please select a valid image."
    );
    return;
  }
  const maxSize =
    5 * 1024 * 1024;
  if (file.size > maxSize) {
    showAlert(
      "The image must not exceed 5 MB."
    );
    return;
  }
  button.disabled = true;
  button.textContent = "Uploading...";
  showLoader();
  try {
    const result =
      await getMySquad();
    if (!result) {
      throw new Error(
        "Unable to verify your registered squad."
      );
    }
    const image =
      await fileToBase64(file);
    let response;
    if (result.squad) {
      if (result.pendingRequest) {
        throw new Error(
          "You already have a pending squad change request."
        );
      }
      if (!result.eligibility?.eligible) {
        throw new Error(
          result.eligibility?.reason === "cooldown" ?
          "You are not yet eligible to change your squad." :
          "You cannot request a squad change right now."
        );
      }
      response =
        await requestSquadChange(image);
    } else {
      response =
        await registerSquad(image);
    }
    if (!response) {
      return;
    }
    input.value = "";
    showAlert(
      result.squad ?
      "Squad change request submitted for admin review." :
      "Your squad has been registered successfully."
    );
    await loadProfileSquad();
  } catch (error) {
    console.error(
      "Squad submission failed:",
      error
    );
    showAlert(
      error.message ||
      "Failed to submit your squad."
    );
  } finally {
    hideLoader();
    button.disabled = false;
    if (button.isConnected) {
      const squad =
        await getMySquad().catch(
          () => null
        );
      button.textContent =
        squad?.squad ?
        "Request Squad Change" :
        "Register Squad";
    }
  }
}
async function submitMatchResult(data) {
  const token = getToken();
  const res = await fetch(
    `${API}/tournaments/${data.tournamentId}/matches/${data.matchId}/submission`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify({
        home_goals: data.homeGoals,
        away_goals: data.awayGoals,
        screenshot: data.screenshot,
        stats: data.stats
      })
    }
  );
  const result = await res.json();
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to submit result."
    );
  }
  return result;
}

async function sendMatchSubmission() {
  closeResultRecord();
  const tournament = getCurrentTournament();
  if (!tournament || !currentMatch) {
    return;
  }
  const homeGoals =
    Number(
      document.getElementById("homeGoals").value
    );
  const awayGoals =
    Number(
      document.getElementById("awayGoals").value
    );
  if (
    isNaN(homeGoals) ||
    isNaN(awayGoals)
  ) {
    openLeagueRecorder(currentMatch);
    return showAlert(
      "Enter both scores."
    );
  }
  const file =
    document
    .getElementById("matchScreenshot")
    .files[0];
  if (!file) {
    openLeagueRecorder(currentMatch);
    return showAlert(
      "Please upload a match screenshot."
    );
    
  }
  showLoader();
  try {
    const screenshot =
      await fileToBase64(file);
    let stats = null;
    try {
      stats =
        await extractMatchStats(file);
    } catch (err) {
      console.error(
        "Statistics detection failed:",
        err
      );
    }
    const hasStats =
      stats &&
      stats.possession &&
      stats.shots &&
      stats.shotsOnTarget;
    hideLoader();
    if (hasStats) {
      const confirmationMessage =
        "Detected Match Statistics:\n\n" +
        "Possession: " +
        stats.possession +
        "\n" +
        "Shots: " +
        stats.shots +
        "\n" +
        "Shots on Target: " +
        stats.shotsOnTarget +
        "\n\n" +
        "Are these statistics correct?";
      const confirmed =
        await showConfirmModal(
          confirmationMessage,
          "Yes, Submit",
          "Cancel"
        );
      if (!confirmed) {
        openLeagueRecorder(currentMatch);
        return;
      }
    } else {
      const submitWithoutStats =
        await showConfirmModal(
          "Match statistics could not be detected.\n\nDo you want to submit the result without statistics?",
          "Yes, Submit",
          "Cancel"
        );
      if (!submitWithoutStats) {
        openLeagueRecorder(currentMatch);
        return;
      }
      stats = null;
    }
    showLoader();
    const submissionData = {
      tournamentId: tournament.id,
      matchId: currentMatch.id,
      homeGoals,
      awayGoals,
      screenshot,
      stats
    };
    await submitMatchResult(
      submissionData
    );
    const matchIndex =
      fixtures.findIndex(
        match =>
        String(match.id) ===
        String(currentMatch.id)
      );
    if (matchIndex !== -1) {
      fixtures[matchIndex] = {
        ...fixtures[matchIndex],
        submission_status: "pending"
      };
    }
    currentMatch = {
      ...currentMatch,
      submission_status: "pending"
    };
    closeResultRecord();
    
      await renderFixtures();
    
    
    showActionModal(
      "Result submitted for admin approval.",
      "success"
    );
  } catch (err) {
    console.error(
      "Match submission error:",
      err
    );
    showAlert(
      err.message
    );
  } finally {
    hideLoader();
  }
}

function waitForOpenCV() {
  return new Promise(resolve => {
    if (
      typeof cv !== "undefined" &&
      cv.Mat
    ) {
      resolve();
      return;
    }
    
    const check =
      setInterval(() => {
        if (
          typeof cv !== "undefined" &&
          cv.Mat
        ) {
          clearInterval(check);
          resolve();
        }
      }, 100);
  });
}

async function extractMatchStats(file) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
  });
  
  const minDimension = 1600;
  const scale = Math.max(1, minDimension / Math.min(image.width, image.height));
  
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(image.src);
  
  
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  
  for (let i = 0; i < data.length; i += 4) {
    const luminance = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    // Gentle contrast stretch: dark text gets darker, yellow background stays bright
    const contrastVal = luminance < 140 ? Math.max(0, luminance - 40) : Math.min(255, luminance + 30);
    data[i] = contrastVal;
    data[i + 1] = contrastVal;
    data[i + 2] = contrastVal;
  }
  ctx.putImageData(imgData, 0, 0);
  
  
  const result = await Tesseract.recognize(canvas, "eng", {
    logger: () => {},
    tessedit_pageseg_mode: 6
  });
  
  const lines = result.data.lines || [];
  const stats = { possession: null, shots: null, shotsOnTarget: null };
  
  const targets = [
    { key: "possession", regex: /poss(?:ession)?/i },
    { key: "shotsOnTarget", regex: /shots?\s*(?:on|0n|in)?\s*target|shotson|target/i },
    { key: "shots", regex: /(?:^|\s)shots?(?:\s|$)|total\s*shots?/i }
  ];
  
  for (const line of lines) {
    const lineText = (line.text || "").trim();
    if (!lineText) continue;
    
    for (const target of targets) {
      if (stats[target.key] !== null) continue;
      
      if (target.regex.test(lineText)) {
        // Collect all words on this specific line that contain numbers
        const numericWords = [];
        
        for (const word of line.words || []) {
          const digitsOnly = String(word.text || "").replace(/[^0-9]/g, "");
          if (digitsOnly && word.bbox) {
            numericWords.push({
              value: Number(digitsOnly),
              x: (word.bbox.x0 + word.bbox.x1) / 2
            });
          }
        }
        
        numericWords.sort((a, b) => a.x - b.x);
        
        if (numericWords.length >= 2) {
          const home = numericWords[0].value;
          const away = numericWords[numericWords.length - 1].value;
          stats[target.key] = [home, away];
        }
      }
    }
  }
  
  
  if (stats.possession) {
    let [home, away] = stats.possession;
    if (home >= 0 && away >= 0 && home <= 100 && away <= 100) {
      if (home + away !== 100) {
        away = 100 - home;
        stats.possession = [home, away];
      }
    } else {
      stats.possession = null;
    }
  }
  
  if (stats.shots && stats.shotsOnTarget) {
    if (stats.shotsOnTarget[0] > stats.shots[0]) stats.shotsOnTarget[0] = stats.shots[0];
    if (stats.shotsOnTarget[1] > stats.shots[1]) stats.shotsOnTarget[1] = stats.shots[1];
  }
  
  return stats;
}



let globalRankingsOffset = 0;
let globalRankingsHasMore = false;
let globalRankingsLoading = false;



function renderGlobalRankings(rankings, append = false) {
  const list = document.getElementById("globalRankingsList");
  if (!list) return;

  if (!rankings.length && !append) {
    list.innerHTML = "<p>No rankings available yet.</p>";
    return;
  }

  const currentUser = getCurrentUser();
  const currentUserId = String(
    currentUser?.id || currentUser?.user_id || ""
  );

  const html = rankings.map((player, index) => {
    const position = globalRankingsOffset - rankings.length + index + 1;

    const isCurrentUser =
      currentUserId !== "" &&
      String(player.id) === currentUserId;

    let positionDisplay;

 if (position === 1) {
  positionDisplay = "🥇 Best";
} else if (position === 2) {
  positionDisplay = "🥈 2nd";
} else if (position === 3) {
  positionDisplay = "🥉 3rd";
} else {
  positionDisplay = "Rank " + position;
}
    const played = Number(player.played) || 0;
    const wins = Number(player.wins) || 0;
    const draws = Number(player.draws) || 0;
    const losses = Number(player.losses) || 0;
    const goalsFor = Number(player.goals_for) || 0;
    const goalsAgainst = Number(player.goals_against) || 0;
    const goalDifference = Number(player.goal_difference) || 0;
    const winPercentage = Number(player.win_percentage) || 0;
    const trophiesWon = Number(player.trophies_won) || 0;
    const currentRating = Number(player.rating ?? 1500);
    const highestRating = Number(player.highest_rating) || 0;
    const highestRank = Number(player.highest_rank) || 0;

    const profilePic = player.profile_pic
      ? escapeHtml(player.profile_pic)
      : "";

    return `
      <div class="global-ranking-row ${
        isCurrentUser ? "current-ranking-user" : ""
      }">
        <div class="ranking-brand-tag">GALATICO ESPORT</div>

          ${
          profilePic
            ?
            `
              <img
                src="${profilePic}"
                alt=""
                class="ranking-card-image"
                loading="lazy"
                decoding="async"
              >
            ` :
            `
              <div class="ranking-card-avatar" aria-hidden="true">
                <svg viewBox="0 0 120 140" class="ranking-avatar-silhouette">
                  <circle cx="60" cy="44" r="24" />
                  <path d="M18 134c0-25 19-42 42-42s42 17 42 42" />
                </svg>
                <span class="ranking-avatar-initial">
                  ${escapeHtml((player.username || "P").charAt(0).toUpperCase())}
                </span>
              </div>
            `
        }
        <div class="ranking-position">
          ${positionDisplay}
        </div>

        <div class="ranking-player">
          <div class="ranking-player-name">
            ${escapeHtml(player.username || "Unknown Player")}
            ${
              isCurrentUser
                ? '<span class="you-badge">YOU</span>'
                : ""
            }
          </div>

          <div class="ranking-stats ${
            isCurrentUser ? "current-ranking-stats" : ""
          }">
            <span>Played: ${played}</span>
            <span>W: ${wins}</span>
            <span>D: ${draws}</span>
            <span>L: ${losses}</span>
            <span>GF: ${goalsFor}</span>
            <span>GA: ${goalsAgainst}</span>
            <span>GD: ${
              goalDifference > 0 ? "+" + goalDifference : goalDifference
            }</span>
            <span>Win: ${winPercentage}%</span>
            <span>Best Rating: ${highestRating || "N/A"}</span>
            <span>Best Rank: ${
              highestRank > 0 ? "#" + highestRank : "N/A"
            }</span>
          </div>
        </div>

        <div class="ranking-rating">
          ${currentRating}
        </div>

        ${
          trophiesWon > 0
            ? `
              <div class="ranking-trophies">
                🏆 ${trophiesWon} ${
                  trophiesWon === 1 ? "Trophy" : "Trophies"
                }
              </div>
            `
            : ""
        }
      </div>
    `;
  }).join("");

  if (append) {
    list.insertAdjacentHTML("beforeend", html);
  } else {
    list.innerHTML = html;
  }
}

async function loadGlobalRankings(reset = false) {
  if (globalRankingsLoading) return [];

  if (reset) {
    globalRankings = [];
    globalRankingsOffset = 0;
    globalRankingsHasMore = true;
  }

  if (!globalRankingsHasMore && !reset) {
    return [];
  }

  const token = getToken();

  if (!token) {
    throw new Error("Authentication required.");
  }

  globalRankingsLoading = true;

  const limit = globalRankingsOffset === 0 ? 15 : 10;

  try {
    showLoader();
    const res = await apiRequest(
      `${API}/rankings/global?limit=${limit}&offset=${globalRankingsOffset}`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      },
      () => loadGlobalRankings(reset)
    );

    if (!res) return [];

    const result = await res.json();

    if (!res.ok || !result.success) {
      throw new Error(
        result.message || "Failed to load global rankings."
      );
    }

    const newRankings = result.rankings || [];

    globalRankings.push(...newRankings);
    globalRankingsOffset += newRankings.length;
    globalRankingsHasMore = Boolean(result.hasMore);

    return newRankings;
  } finally {
    hideLoader();
    globalRankingsLoading = false;
  }
}

async function showGlobalRankings() {
  goBackHome();
  leaveHome();

  document
    .querySelectorAll(
      "#mySection, #noticeSection, #publicSection, #hallOfFameSection"
    )
    .forEach(section => {
      section.style.display = "none";
    });

  const rankingsSection = document.getElementById("globalRankingsSection");

  if (!rankingsSection) return;

  rankingsSection.style.display = "block";

  const list = document.getElementById("globalRankingsList");

  if (!list) return;

  list.innerHTML = "<p>Loading rankings...</p>";

  try {
    const rankings = await loadGlobalRankings(true);

    renderGlobalRankings(rankings);

    const button = document.getElementById("globalRankingsSeeMore");

    if (button) {
      button.style.display = globalRankingsHasMore ? "block" : "none";
      button.textContent = "See More";
    }
  } catch (error) {
    console.error("Failed to load global rankings:", error);
    list.innerHTML = "<p>Failed to load rankings.</p>";
  }
}

async function loadMoreGlobalRankings() {
  if (globalRankingsLoading || !globalRankingsHasMore) return;

  const button = document.getElementById("globalRankingsSeeMore");

  if (button) {
    button.disabled = true;
    button.textContent = "Loading...";
  }

  try {
    const rankings = await loadGlobalRankings();

    renderGlobalRankings(rankings, true);

    if (button) {
      button.style.display = globalRankingsHasMore ? "block" : "none";
      button.disabled = false;
      button.textContent = "See More";
    }
  } catch (error) {
    console.error("Failed to load more rankings:", error);

    if (button) {
      button.disabled = false;
      button.textContent = "Try Again";
    }
  }
}


function closeGlobalRankings() {
  const rankingsSection =
    document.getElementById(
      "globalRankingsSection"
    );
  
  if (rankingsSection) {
    rankingsSection.style.display = "none";
  }
  
  const mySection =
    document.getElementById("mySection");
  const noticeSection =
    document.getElementById("noticeSection");
  
  if (mySection) {
    mySection.style.display = "block";
  }
  
  if (noticeSection) {
    noticeSection.style.display = "block";
  }
  
}



async function getMySquad() {
  const token = getToken();
  const res = await apiRequest(
    `${API}/squad`,
    {
      headers: {
        Authorization: token
      }
    },
    () => getMySquad()
  );
  if (!res) return null;
  const result = await res.json();
  if (res.status === 404) {
    return {
      success: true,
      squad: null,
      message: "You have not registered a squad yet."
    };
  }
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load your registered squad."
    );
  }
  return result;
}
async function registerSquad(image) {
  const token = getToken();
  const res = await apiRequest(
    `${API}/squad`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify({
        image
      })
    },
    () => registerSquad(image)
  );
  if (!res) return null;
  const result = await res.json();
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to register your squad."
    );
  }
  return result.squad;
}
async function requestSquadChange(image) {
  const token = getToken();
  const res = await apiRequest(
    `${API}/squad/change-requests`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify({
        image
      })
    },
    () => requestSquadChange(image)
  );
  if (!res) return null;
  const result = await res.json();
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to submit squad change request."
    );
  }
  return result.request;
}
async function getAdminSquadChangeRequests() {
  const token = getToken();
  const res = await apiRequest(
    `${API}/admin/squad-change-requests`,
    {
      headers: {
        Authorization: token
      }
    },
    () => getAdminSquadChangeRequests()
  );
  if (!res) return null;
  const result = await res.json();
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load squad change requests."
    );
  }
  return result.requests || [];
}
async function reviewSquadChangeRequest(
  requestId,
  decision,
  rejectionReason = null
) {
  const token = getToken();
  const res = await apiRequest(
    `${API}/admin/squad-change-requests/${encodeURIComponent(requestId)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify({
        decision,
        rejection_reason: rejectionReason
      })
    },
    () => reviewSquadChangeRequest(
      requestId,
      decision,
      rejectionReason
    )
  );
  if (!res) return null;
  const result = await res.json();
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to review squad change request."
    );
  }
  return result;
}
async function getUserSquad(userId) {
  const token = getToken();
  const res = await apiRequest(
    `${API}/users/${encodeURIComponent(userId)}/squad`,
    {
      headers: {
        Authorization: token
      }
    },
    () => getUserSquad(userId)
  );
  if (!res) return null;
  const result = await res.json();
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to load player's squad."
    );
  }
  return result.squad;
}

async function getTournamentTeamSquad(
  tournamentId,
  teamId
) {
  const token = getToken();
  
  if (!token) {
    throw new Error("You are not logged in.");
  }
  
  const res = await apiRequest(
    `${API}/tournaments/${encodeURIComponent(tournamentId)}/teams/${encodeURIComponent(teamId)}/squad`,
    {
      method: "GET",
      headers: {
        Authorization: token
      }
    },
    () => getTournamentTeamSquad(
      tournamentId,
      teamId
    )
  );
  
  if (!res) {
    throw new Error("No response from server.");
  }
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    if (res.status === 404) {
      return null;
    }
    
    throw new Error(
      result.message ||
      "Failed to load the registered squad."
    );
  }
  
  return result.squad;
}

async function deductTournamentPlayerPoints(
  tournamentId,
  userId,
  teamId,
  points,
  reason
) {
  const token = getToken();
  if (!token) {
    throw new Error("Invalid session.");
  }
  if (!tournamentId) {
    throw new Error("Invalid tournament.");
  }
  if (!userId || !teamId) {
    throw new Error("Select a valid tournament player.");
  }
  if (
    !Number.isSafeInteger(Number(points)) ||
    Number(points) <= 0
  ) {
    throw new Error(
      "Points deduction must be a positive whole number."
    );
  }
  if (
    typeof reason !== "string" ||
    !reason.trim()
  ) {
    throw new Error(
      "A reason for the deduction is required."
    );
  }
  const response = await apiRequest(
    `${API}/tournaments/${encodeURIComponent(tournamentId)}/disciplinary-actions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify({
        user_id: userId,
        team_id: teamId,
        points: Number(points),
        reason: reason.trim()
      })
    },
    deductTournamentPlayerPoints
  );
  if (!response) {
    return null;
  }
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(
      data.message ||
      "Failed to deduct tournament points."
    );
  }
  return data;
}
async function reverseTournamentPlayerDeduction(
  tournamentId,
  actionId,
  reversalReason
) {
  const token = getToken();
  if (!token) {
    throw new Error("Invalid session.");
  }
  if (!tournamentId || !actionId) {
    throw new Error(
      "Invalid tournament or disciplinary action."
    );
  }
  if (
    typeof reversalReason !== "string" ||
    !reversalReason.trim()
  ) {
    throw new Error(
      "A reason for reversing the deduction is required."
    );
  }
  const response = await apiRequest(
    `${API}/tournaments/${encodeURIComponent(tournamentId)}/disciplinary-actions/${encodeURIComponent(actionId)}/reverse`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token
      },
      body: JSON.stringify({
        reversal_reason: reversalReason.trim()
      })
    },
    reverseTournamentPlayerDeduction
  );
  if (!response) {
    return null;
  }
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(
      data.message ||
      "Failed to reverse disciplinary action."
    );
  }
  return data;
}

function openDisciplinaryModal() {
  const modal = document.getElementById(
    "disciplinaryModal"
  );
  const tournament = getCurrentTournament();
  if (!modal) {
    showAlert("Disciplinary modal was not found.");
    return;
  }
  if (!tournament || !tournament.id) {
    showAlert("Select a tournament first.");
    return;
  }
  const players = Array.isArray(
      tournament.tournament_players
    ) ?
    tournament.tournament_players : [];
  document.getElementById(
    "disciplinaryTournamentName"
  ).textContent = tournament.name || "Tournament";
  document.getElementById(
      "disciplinaryPlayerCount"
    ).textContent =
    `${players.length} registered player${players.length === 1 ? "" : "s"}`;
  const select = document.getElementById(
    "disciplinaryPlayer"
  );
  select.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = players.length ?
    "Choose a tournament player" :
    "No registered players found";
  select.appendChild(placeholder);
  players.forEach(player => {
    const option = document.createElement("option");
    option.value = JSON.stringify({
      user_id: player.user_id,
      team_id: player.team_id
    });
    option.textContent =
      `${player.team_name || "Unnamed team"} — ${Number(player.points) || 0} points`;
    option.disabled = !player.user_id || !player.team_id;
    select.appendChild(option);
  });
  document.getElementById(
    "disciplinaryForm"
  ).reset();
  document.getElementById(
    "disciplinarySelectedPlayer"
  ).style.display = "none";
  document.getElementById(
    "disciplinarySummary"
  ).style.display = "none";
  document.getElementById(
    "disciplinaryPointsPreview"
  ).textContent = "Select a player to preview the deduction.";
  hideDisciplinaryError();
  disciplinarySubmitting = false;
  const submitButton = document.getElementById(
    "disciplinarySubmitBtn"
  );
  submitButton.disabled = players.length === 0;
  submitButton.textContent = "Apply Deduction";
  modal.style.display = "flex";
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeDisciplinaryModal() {
  if (disciplinarySubmitting) {
    return;
  }
  const modal = document.getElementById(
    "disciplinaryModal"
  );
  if (modal) {
    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");
  }
  document.body.style.overflow = "";
}

function getDisciplinarySelectedPlayer() {
  const select = document.getElementById(
    "disciplinaryPlayer"
  );
  if (!select.value) {
    return null;
  }
  try {
    return JSON.parse(select.value);
  } catch {
    return null;
  }
}

function showDisciplinaryError(message) {
  const error = document.getElementById(
    "disciplinaryError"
  );
  error.textContent = message;
  error.style.display = "block";
}

function hideDisciplinaryError() {
  const error = document.getElementById(
    "disciplinaryError"
  );
  error.textContent = "";
  error.style.display = "none";
}

function updateDisciplinaryPlayerPreview() {
  const tournament = getCurrentTournament();
  const selected = getDisciplinarySelectedPlayer();
  const playerCard = document.getElementById(
    "disciplinarySelectedPlayer"
  );
  const summary = document.getElementById(
    "disciplinarySummary"
  );
  const preview = document.getElementById(
    "disciplinaryPointsPreview"
  );
  if (!selected || !tournament) {
    playerCard.style.display = "none";
    summary.style.display = "none";
    preview.textContent =
      "Select a player to preview the deduction.";
    return;
  }
  const players = Array.isArray(
      tournament.tournament_players
    ) ?
    tournament.tournament_players : [];
  const player = players.find(item =>
    String(item.user_id) === String(selected.user_id) &&
    String(item.team_id) === String(selected.team_id)
  );
  if (!player) {
    playerCard.style.display = "none";
    summary.style.display = "none";
    preview.textContent = "Player not found in this tournament.";
    return;
  }
  const currentPoints = Number(player.points) || 0;
  document.getElementById(
    "disciplinarySelectedPlayerName"
  ).textContent = player.team_name || "Unnamed team";
  document.getElementById(
      "disciplinarySelectedPlayerTeam"
    ).textContent =
    player.has_point_deduction ?
    "Has an active point deduction" :
    "No active point deductions";
  document.getElementById(
      "disciplinaryPlayerAvatar"
    ).textContent =
    (player.team_name || "P").trim().charAt(0).toUpperCase();
  document.getElementById(
    "disciplinaryCurrentPoints"
  ).textContent = currentPoints;
  playerCard.style.display = "flex";
  const pointsInput = document.getElementById(
    "disciplinaryPoints"
  );
  const points = Number(pointsInput.value);
  if (
    pointsInput.value &&
    Number.isSafeInteger(points) &&
    points > 0
  ) {
    const pointsAfter = currentPoints - points;
    document.getElementById(
      "disciplinaryPointsAfter"
    ).textContent = pointsAfter;
    summary.style.display = "flex";
    preview.textContent =
      pointsAfter < 0 ?
      "Warning: this deduction will make the player's points negative." :
      `The player will lose ${points} point${points === 1 ? "" : "s"}.`;
  } else {
    summary.style.display = "none";
    preview.textContent =
      `Current points: ${currentPoints}. Enter a positive whole number.`;
  }
}

async function submitDisciplinaryDeduction(event) {
  event.preventDefault();
  if (disciplinarySubmitting) {
    return;
  }
  hideDisciplinaryError();
  const tournament = getCurrentTournament();
  const selected = getDisciplinarySelectedPlayer();
  const pointsInput = document.getElementById(
    "disciplinaryPoints"
  );
  const reasonInput = document.getElementById(
    "disciplinaryReason"
  );
  const points = Number(pointsInput.value);
  const reason = reasonInput.value.trim();
  if (!tournament || !tournament.id) {
    showDisciplinaryError("Select a valid tournament.");
    return;
  }
  if (
    !selected ||
    !selected.user_id ||
    !selected.team_id
  ) {
    showDisciplinaryError(
      "Select a valid tournament player."
    );
    return;
  }
  if (
    !Number.isSafeInteger(points) ||
    points <= 0
  ) {
    showDisciplinaryError(
      "Enter a positive whole number of points to deduct."
    );
    pointsInput.focus();
    return;
  }
  if (!reason) {
    showDisciplinaryError(
      "Enter a reason for the deduction."
    );
    reasonInput.focus();
    return;
  }
  disciplinarySubmitting = true;
  const submitButton = document.getElementById(
    "disciplinarySubmitBtn"
  );
  submitButton.disabled = true;
  submitButton.textContent = "Confirming...";
  const disciplinaryModal = document.getElementById(
    "disciplinaryModal"
  );
  disciplinaryModal.style.display = "none";
  disciplinaryModal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  try {
    const confirmed = await showConfirmModal(
      `Are you sure you want to deduct ${points} point${points === 1 ? "" : "s"} from ${document.getElementById("disciplinarySelectedPlayerName").textContent}? This deduction will affect the tournament standings.`,
      "Apply Deduction",
      "Cancel"
    );
    if (!confirmed) {
      disciplinaryModal.style.display = "flex";
      disciplinaryModal.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      return;
    }
    submitButton.textContent = "Applying...";
    const result = await deductTournamentPlayerPoints(
      tournament.id,
      selected.user_id,
      selected.team_id,
      points,
      reason
    );
    if (!result) {
      disciplinaryModal.style.display = "flex";
      disciplinaryModal.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      return;
    }
    disciplinaryModal.style.display = "none";
    disciplinaryModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    showActionModal(
      result.message || "Points deducted successfully.",
      "success"
    );
    window.dispatchEvent(
      new CustomEvent("tournamentDisciplinaryAction", {
        detail: {
          tournamentId: tournament.id,
          userId: selected.user_id,
          teamId: selected.team_id,
          action: result.action
        }
      })
    );
  } catch (error) {
    disciplinaryModal.style.display = "flex";
    disciplinaryModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    showDisciplinaryError(
      error.message || "Failed to apply the deduction."
    );
  } finally {
    disciplinarySubmitting = false;
    submitButton.disabled = false;
    submitButton.textContent = "Apply Deduction";
  }
}
document.getElementById(
  "disciplinaryPlayer"
).addEventListener(
  "change",
  updateDisciplinaryPlayerPreview
);
document.getElementById(
  "disciplinaryPoints"
).addEventListener(
  "input",
  updateDisciplinaryPlayerPreview
);
document.getElementById(
  "disciplinaryForm"
).addEventListener(
  "submit",
  submitDisciplinaryDeduction
);

async function getTournamentDisciplinaryActions(
  tournamentId
) {
  const token = getToken();
  
  if (!token) {
    throw new Error("Invalid session.");
  }
  
  if (!tournamentId) {
    throw new Error("Invalid tournament.");
  }
  
  const response = await apiRequest(
    `${API}/tournaments/${encodeURIComponent(tournamentId)}/disciplinary-actions`,
    {
      method: "GET",
      headers: {
        Authorization: token
      }
    },
    getTournamentDisciplinaryActions
  );
  
  if (!response) {
    return null;
  }
  
  const data = await response.json();
  
  if (!response.ok || !data.success) {
    throw new Error(
      data.message ||
      "Failed to load disciplinary actions."
    );
  }
  
  return data.actions || [];
}

async function showDisciplinaryReversalSection() {
  const section = document.getElementById(
    "disciplinaryActionsSection"
  );
  
  if (!section) return;
  
  section.style.display = "flex";
  
  await loadDisciplinaryActions();
}
async function loadDisciplinaryActions() {
  const container = document.getElementById(
    "disciplinaryActionsList"
  );
  
  if (!container) return;
  
  container.innerHTML = `
    <div class="disciplinary-empty-state">
      Loading disciplinary records...
    </div>
  `;
  
  try {
    const tournament = getCurrentTournament();
    
    if (!tournament?.id) {
      throw new Error("No tournament selected.");
    }
    
    const actions =
      await getTournamentDisciplinaryActions(
        tournament.id
      );
    
    if (actions === null) return;
    
    renderDisciplinaryActions(actions);
  } catch (error) {
    container.innerHTML = `
      <div class="disciplinary-empty-state">
        ${escapeHtml(
          error.message ||
          "Failed to load disciplinary records."
        )}
      </div>
    `;
  }
}

function formatDisciplinaryDate(timestamp) {
  if (
    timestamp === null ||
    timestamp === undefined ||
    timestamp === ""
  ) {
    return "—";
  }
  
  const value = Number(timestamp);
  
  if (!Number.isFinite(value)) {
    return "—";
  }
  
  const date = new Date(value);
  
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
}

function renderDisciplinaryActions(actions) {
  const container = document.getElementById(
    "disciplinaryActionsList"
  );
  if (!container) return;
  const currentUser = getCurrentUser();
  const isAdmin = currentUser?.role === "admin";
  if (!actions || actions.length === 0) {
    container.innerHTML = `
      <div class="disciplinary-empty-state">
        No disciplinary history available.
      </div>
    `;
    return;
  }
  const formatDate = timestamp => {
    if (
      timestamp === null ||
      timestamp === undefined ||
      timestamp === ""
    ) {
      return "Not available";
    }
    const value = Number(timestamp);
    if (!Number.isFinite(value)) {
      return "Not available";
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "Not available";
    }
    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
  };
  container.innerHTML = actions.map(action => {
    const playerName = escapeHtml(
      action.username || "Unknown Player"
    );
    const teamName = escapeHtml(
      action.team_name || "Unknown Team"
    );
    const reason = escapeHtml(
      action.reason || "No reason provided"
    );
    const points = Number(action.points_deducted) || 0;
    const currentPoints =
      action.current_points != null ?
      Number(action.current_points) :
      null;
    const status = action.status || "unknown";
    const isReversed = status === "reversed";
    const isActive = status === "active";
    const statusLabel = isReversed ?
      "Reversed" :
      isActive ?
      "Active" :
      status.charAt(0).toUpperCase() + status.slice(1);
    const statusClass = isReversed ?
      "reversed" :
      isActive ?
      "active" :
      "unknown";
    const issuedDate = formatDate(action.issued_at);
    const reversedDate = formatDate(action.reversed_at);
    const issuedBy = escapeHtml(
      action.issued_by_username || "Unknown administrator"
    );
    const reversedBy = escapeHtml(
      action.reversed_by_username || "Not applicable"
    );
    const reversalReason = escapeHtml(
      action.reversal_reason || "No reversal reason provided"
    );
    const actionId = escapeHtml(action.id || "");
    const hasCurrentPoints =
      currentPoints !== null &&
      Number.isFinite(currentPoints);
    return `
      <div class="disciplinary-action-card ${statusClass}">
        <div class="disciplinary-action-top">
          <div class="disciplinary-player-info">
            <h3 class="disciplinary-player-name">
              ${playerName}
            </h3>
            <div class="disciplinary-team-name">
              ${teamName}
            </div>
          </div>
          <div class="disciplinary-action-badges">
            <span class="disciplinary-points-badge">
              -${points} ${points === 1 ? "Point" : "Points"}
            </span>
            <span class="disciplinary-status-badge ${statusClass}">
              ${escapeHtml(statusLabel)}
            </span>
          </div>
        </div>
        <div class="disciplinary-action-details">
          <div class="disciplinary-detail-row">
            <span class="disciplinary-detail-label">
              Reason
            </span>
            <span class="disciplinary-detail-value">
              ${reason}
            </span>
          </div>
          <div class="disciplinary-detail-row">
            <span class="disciplinary-detail-label">
              Issued by
            </span>
            <span class="disciplinary-detail-value">
              ${issuedBy}
            </span>
          </div>
          <div class="disciplinary-detail-row">
            <span class="disciplinary-detail-label">
              Date issued
            </span>
            <span class="disciplinary-detail-value">
              ${escapeHtml(issuedDate)}
            </span>
          </div>
          <div class="disciplinary-detail-row">
            <span class="disciplinary-detail-label">
              Current points
            </span>
            <span class="disciplinary-detail-value">
              ${
                hasCurrentPoints
                  ? escapeHtml(String(currentPoints))
                  : "Unavailable"
              }
            </span>
          </div>
          ${
            isReversed
              ? `
                <div class="disciplinary-reversal-details">
                  <div class="disciplinary-detail-row">
                    <span class="disciplinary-detail-label">
                      Reversed by
                    </span>
                    <span class="disciplinary-detail-value">
                      ${reversedBy}
                    </span>
                  </div>
                  <div class="disciplinary-detail-row">
                    <span class="disciplinary-detail-label">
                      Date reversed
                    </span>
                    <span class="disciplinary-detail-value">
                      ${escapeHtml(reversedDate)}
                    </span>
                  </div>
                  <div class="disciplinary-detail-row">
                    <span class="disciplinary-detail-label">
                      Reversal reason
                    </span>
                    <span class="disciplinary-detail-value">
                      ${reversalReason}
                    </span>
                  </div>
                </div>
              `
              : ""
          }
        </div>
        ${
          isAdmin && isActive
            ? `
              <button
                type="button"
                class="disciplinary-reverse-btn"
                data-action-id="${actionId}"
              >
                Reverse Deduction
              </button>
            `
            : ""
        }
      </div>
    `;
  }).join("");
  container
    .querySelectorAll(".disciplinary-reverse-btn")
    .forEach(button => {
      button.addEventListener("click", async () => {
        await reverseDisciplinaryAction(
          button.dataset.actionId
        );
      });
    });
}


async function reverseDisciplinaryAction(actionId) {
  if (disciplinaryReversalSubmitting) {
    return;
  }
  const currentUser = getCurrentUser();
  if (currentUser?.role !== "admin") {
    showActionModal(
      "Only an administrator can reverse a deduction.",
      "error"
    );
    return;
  }
  if (!actionId) {
    showActionModal(
      "The disciplinary action ID is missing.",
      "error"
    );
    return;
  }
  const form = document.getElementById(
    "disciplinaryReversalForm"
  );
  const actionInput = document.getElementById(
    "disciplinaryReversalActionId"
  );
  const reasonInput = document.getElementById(
    "disciplinaryReversalReason"
  );
  const section = document.getElementById(
    "disciplinaryActionsSection"
  );
  if (!form || !actionInput || !reasonInput || !section) {
    showActionModal(
      "The disciplinary reversal form could not be found.",
      "error"
    );
    return;
  }
  actionInput.value = actionId;
  reasonInput.value = "";
  form.style.display = "block";
  form.scrollIntoView({
    behavior: "smooth",
    block: "nearest"
  });
  reasonInput.focus();
}

document.getElementById(
  "disciplinaryReversalReasonForm"
)?.addEventListener("submit", async function(event) {
  event.preventDefault();
  if (disciplinaryReversalSubmitting) {
    return;
  }
  const reasonInput = document.getElementById(
    "disciplinaryReversalReason"
  );
  const actionInput = document.getElementById(
    "disciplinaryReversalActionId"
  );
  const submitButton = document.getElementById(
    "submitDisciplinaryReversal"
  );
  const form = document.getElementById(
    "disciplinaryReversalForm"
  );
  const reversalReason = reasonInput.value.trim();
  const actionId = actionInput.value;
  if (!actionId) {
    showActionModal(
      "Select a disciplinary action to reverse.",
      "error"
    );
    return;
  }
  if (!reversalReason) {
    reasonInput.focus();
    showActionModal(
      "Enter a reason for reversing this deduction.",
      "error"
    );
    return;
  }
  const tournament = getCurrentTournament();
  if (!tournament?.id) {
    showActionModal(
      "No tournament is currently selected.",
      "error"
    );
    return;
  }
  disciplinaryReversalSubmitting = true;
  submitButton.disabled = true;
  submitButton.textContent = "Reversing...";
  try {
    const result = await reverseTournamentPlayerDeduction(
      tournament.id,
      actionId,
      reversalReason
    );
    if (!result) {
      throw new Error(
        "No response was received. Please check your connection and try again."
      );
    }
    form.style.display = "none";
    window.dispatchEvent(
      new CustomEvent("tournamentDisciplinaryAction", {
        detail: {
          tournamentId: tournament.id,
          action: "reversed",
          actionId
        }
      })
    );
    showActionModal(
      "The deduction has been reversed successfully.",
      "success"
    );
    await loadDisciplinaryActions();
  } catch (error) {
    showActionModal(
      error.message ||
      "Failed to reverse the disciplinary deduction.",
      "error"
    );
  } finally {
    disciplinaryReversalSubmitting = false;
    submitButton.disabled = false;
    submitButton.textContent = "Confirm Reversal";
  }
});
document.getElementById(
  "cancelDisciplinaryReversal"
)?.addEventListener("click", function() {
  const form = document.getElementById(
    "disciplinaryReversalForm"
  );
  const reasonInput = document.getElementById(
    "disciplinaryReversalReason"
  );
  const actionInput = document.getElementById(
    "disciplinaryReversalActionId"
  );
  if (form) {
    form.style.display = "none";
  }
  if (reasonInput) {
    reasonInput.value = "";
  }
  if (actionInput) {
    actionInput.value = "";
  }
});
document.getElementById(
  "closeDisciplinaryActions"
)?.addEventListener("click", function() {
  const section = document.getElementById(
    "disciplinaryActionsSection"
  );
  
  const form = document.getElementById(
    "disciplinaryReversalForm"
  );
  
  if (section) {
    section.style.display = "none";
  }
  
  if (form) {
    form.style.display = "none";
  }
});


async function getHeadToHeadComparison(
  player1Id,
  player2Id
) {
  if (!player1Id || !player2Id) {
    throw new Error(
      "Select two players to compare."
    );
  }
  
  if (player1Id === player2Id) {
    throw new Error(
      "Select two different players."
    );
  }
  
  const params = new URLSearchParams({
    player1_id: player1Id,
    player2_id: player2Id
  });
  
  const res = await apiRequest(
    `${API}/players/head-to-head?${params.toString()}`,
    {
      headers: {
        Authorization: getToken()
      }
    },
    () => getHeadToHeadComparison(
      player1Id,
      player2Id
    )
  );
  
  if (!res) return null;
  
  const result = await res.json();
  
  if (!res.ok || !result.success) {
    throw new Error(
      result.message ||
      "Failed to compare players."
    );
  }
  
  return result;
}


function openPlayerComparison() {
  const rankingsSection = document.getElementById(
    "globalRankingsSection"
  );
  
  const comparisonSection = document.getElementById(
    "playerComparisonSection"
  );
  
  if (!comparisonSection) {
    return;
  }
  
  if (rankingsSection) {
    rankingsSection.style.display = "none";
  }
  
  document
    .querySelectorAll(
      "#mySection, #noticeSection, #publicSection, #hallOfFameSection"
    )
    .forEach(section => {
      section.style.display = "none";
    });
  
  comparisonSection.style.display = "block";
  
  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

function backToGlobalRankings() {
  const comparisonSection = document.getElementById(
    "playerComparisonSection"
  );
  
  const rankingsSection = document.getElementById(
    "globalRankingsSection"
  );
  
  if (comparisonSection) {
    comparisonSection.style.display = "none";
  }
  
  if (rankingsSection) {
    rankingsSection.style.display = "block";
  }
  
  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const openButton = document.getElementById(
    "openPlayerComparisonButton"
  );
  
  const backButton = document.getElementById(
    "backToRankingsButton"
  );
  
  if (openButton) {
    openButton.addEventListener(
      "click",
      openPlayerComparison
    );
  }
  
  if (backButton) {
    backButton.addEventListener(
      "click",
      backToGlobalRankings
    );
  }
});


let comparisonSelectedPlayer1 = null;
let comparisonSelectedPlayer2 = null;
const comparisonSearchTimers = {};
const comparisonSearchRequests = {};
const comparisonSearchResults = {};
async function searchComparisonPlayers(query) {
  const searchQuery = String(query || "").trim();
  if (searchQuery.length < 2) {
    return [];
  }
  const params = new URLSearchParams({
    q: searchQuery
  });
  const response = await apiRequest(
    `${API}/players/search?${params.toString()}`,
    {
      headers: {
        Authorization: getToken()
      }
    },
    () => searchComparisonPlayers(searchQuery)
  );
  if (!response) {
    return [];
  }
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Failed to search players."
    );
  }
  return Array.isArray(result.players) ?
    result.players : [];
}


function renderComparisonRecentMatches(matches, player1, player2) {
  if (!Array.isArray(matches) || matches.length === 0) {
    return `
      <div class="comparison-no-matches">
        No head-to-head matches found between these players.
      </div>
    `;
  }

  return `
    <div class="comparison-matches-list">
      ${matches.slice(0, 5).map(match => {
        const homeId = String(match.home_player_id ?? "");
        const awayId = String(match.away_player_id ?? "");
        const p1Id = String(player1.id);

        const homeScore = Number(match.home_score);
        const awayScore = Number(match.away_score);

        let resultLabel = "Draw";
        let resultClass = "draw";

        if (homeScore > awayScore) {
          const player1Won = homeId === p1Id;

          resultLabel = player1Won
            ? `${player1.username} won`
            : `${player2.username} won`;

          resultClass = player1Won ? "win" : "loss";
        } else if (awayScore > homeScore) {
          const player1Won = awayId === p1Id;

          resultLabel = player1Won
            ? `${player1.username} won`
            : `${player2.username} won`;

          resultClass = player1Won ? "win" : "loss";
        }

        return `
          <div class="comparison-match-card">
            <div class="comparison-match-tournament">
              ${comparisonResultsEscape(match.tournament_name || "Tournament")}
            </div>

            <div class="comparison-match-score">
              <span class="comparison-match-player">
                ${comparisonResultsEscape(match.home_player_name || "Player 1")}
              </span>

              <strong>
                ${comparisonResultsNumber(match.home_score)} -
                ${comparisonResultsNumber(match.away_score)}
              </strong>

              <span class="comparison-match-player">
                ${comparisonResultsEscape(match.away_player_name || "Player 2")}
              </span>
            </div>

            <div class="comparison-match-result ${resultClass}">
              ${comparisonResultsEscape(resultLabel)}
            </div>

            <div class="comparison-match-date">
              ${comparisonResultsEscape(comparisonResultsDate(match.played_at))}
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}


function renderComparisonPlayerSuggestions(
  players,
  playerNumber
) {
  const suggestions = document.getElementById(
    `comparisonPlayer${playerNumber}Suggestions`
  );
  if (!suggestions) return;
  comparisonSearchResults[playerNumber] = players;
  if (!players.length) {
    suggestions.innerHTML = `
      <div class="player-search-empty">
        No players found.
      </div>
    `;
    suggestions.style.display = "block";
    return;
  }
  suggestions.innerHTML = players.map(player => `
    <button
      type="button"
      class="player-search-suggestion"
      data-player-id="${comparisonSearchEscapeHtml(player.id)}"
    >
      <span class="player-search-suggestion-name">
        ${comparisonSearchEscapeHtml(player.username)}
      </span>
      <span class="player-search-suggestion-rating">
        Rating: ${Number(player.rating ?? 0).toLocaleString()}
      </span>
    </button>
  `).join("");
  suggestions.style.display = "block";
  suggestions.querySelectorAll(
    ".player-search-suggestion"
  ).forEach(button => {
    button.addEventListener("click", () => {
      const player = players.find(
        item => String(item.id) === button.dataset.playerId
      );
      if (player) {
        selectComparisonPlayer(player, playerNumber);
      }
    });
  });
}

function selectComparisonPlayer(player, playerNumber) {
  const otherPlayer = playerNumber === 1 ?
    comparisonSelectedPlayer2 :
    comparisonSelectedPlayer1;
  if (
    otherPlayer &&
    String(otherPlayer.id) === String(player.id)
  ) {
    showComparisonSearchMessage(
      "Please select two different players."
    );
    return;
  }
  if (playerNumber === 1) {
    comparisonSelectedPlayer1 = player;
  } else {
    comparisonSelectedPlayer2 = player;
  }
  const input = document.getElementById(
    `comparisonPlayer${playerNumber}Search`
  );
  const suggestions = document.getElementById(
    `comparisonPlayer${playerNumber}Suggestions`
  );
  const selected = document.getElementById(
    `comparisonPlayer${playerNumber}Selected`
  );
  if (input) {
    input.value = player.username;
  }
  if (suggestions) {
    suggestions.innerHTML = "";
    suggestions.style.display = "none";
  }
  if (selected) {
    selected.innerHTML = `
      <div class="comparison-selected-player has-player">
        <span>
          ${comparisonSearchEscapeHtml(player.username)}
        </span>
        <span>
          Rating: ${Number(player.rating ?? 0).toLocaleString()}
        </span>
        <button
          type="button"
          class="comparison-remove-player"
          aria-label="Remove selected player"
        >
          ×
        </button>
      </div>
    `;
    selected.querySelector(
      ".comparison-remove-player"
    )?.addEventListener("click", () => {
      clearComparisonSearchSelection(playerNumber);
    });
  }
  updateComparisonSearchButton();
  clearComparisonSearchMessage();
}

function clearComparisonSearchSelection(playerNumber) {
  if (playerNumber === 1) {
    comparisonSelectedPlayer1 = null;
  } else {
    comparisonSelectedPlayer2 = null;
  }
  const input = document.getElementById(
    `comparisonPlayer${playerNumber}Search`
  );
  const selected = document.getElementById(
    `comparisonPlayer${playerNumber}Selected`
  );
  const suggestions = document.getElementById(
    `comparisonPlayer${playerNumber}Suggestions`
  );
  if (input) {
    input.value = "";
    input.focus();
  }
  if (selected) {
    selected.textContent = "No player selected";
  }
  if (suggestions) {
    suggestions.innerHTML = "";
    suggestions.style.display = "none";
  }
  updateComparisonSearchButton();
}

function updateComparisonSearchButton() {
  const button = document.getElementById(
    "comparePlayersButton"
  );
  if (!button) return;
  button.disabled = !(
    comparisonSelectedPlayer1 &&
    comparisonSelectedPlayer2 &&
    String(comparisonSelectedPlayer1.id) !==
    String(comparisonSelectedPlayer2.id)
  );
}

function showComparisonSearchMessage(message) {
  const element = document.getElementById(
    "playerComparisonMessage"
  );
  if (!element) return;
  element.textContent = message;
  element.style.display = "block";
}

function clearComparisonSearchMessage() {
  const element = document.getElementById(
    "playerComparisonMessage"
  );
  if (!element) return;
  element.textContent = "";
  element.style.display = "none";
}

function setupComparisonPlayerSearch(playerNumber) {
  const input = document.getElementById(
    `comparisonPlayer${playerNumber}Search`
  );
  const suggestions = document.getElementById(
    `comparisonPlayer${playerNumber}Suggestions`
  );
  if (!input || input.dataset.searchInitialized === "true") {
    return;
  }
  input.dataset.searchInitialized = "true";
  input.addEventListener("input", () => {
    const query = input.value.trim();
    clearTimeout(comparisonSearchTimers[playerNumber]);
    comparisonSearchRequests[playerNumber] =
      (comparisonSearchRequests[playerNumber] || 0) + 1;
    const requestNumber =
      comparisonSearchRequests[playerNumber];
    if (playerNumber === 1) {
      comparisonSelectedPlayer1 = null;
    } else {
      comparisonSelectedPlayer2 = null;
    }
    const selected = document.getElementById(
      `comparisonPlayer${playerNumber}Selected`
    );
    if (selected) {
      selected.textContent = "No player selected";
    }
    updateComparisonSearchButton();
    clearComparisonSearchMessage();
    if (!suggestions) return;
    if (query.length < 2) {
      suggestions.innerHTML = "";
      suggestions.style.display = "none";
      return;
    }
    suggestions.innerHTML = `
      <div class="player-search-empty">
        Searching players...
      </div>
    `;
    suggestions.style.display = "block";
    comparisonSearchTimers[playerNumber] = setTimeout(
      async () => {
          try {
            const players = await searchComparisonPlayers(query);
            if (
              requestNumber !==
              comparisonSearchRequests[playerNumber] ||
              input.value.trim() !== query
            ) {
              return;
            }
            renderComparisonPlayerSuggestions(
              players,
              playerNumber
            );
          } catch (error) {
            if (
              requestNumber !==
              comparisonSearchRequests[playerNumber]
            ) {
              return;
            }
            suggestions.innerHTML = `
            <div class="player-search-empty">
              ${comparisonSearchEscapeHtml(
                error.message || "Unable to search players."
              )}
            </div>
          `;
            suggestions.style.display = "block";
          }
        },
        300
    );
  });
  input.addEventListener("focus", () => {
    const query = input.value.trim();
    if (
      query.length >= 2 &&
      comparisonSearchResults[playerNumber]
    ) {
      renderComparisonPlayerSuggestions(
        comparisonSearchResults[playerNumber],
        playerNumber
      );
    }
  });
  document.addEventListener("click", event => {
    if (
      !input.contains(event.target) &&
      !suggestions?.contains(event.target)
    ) {
      if (suggestions) {
        suggestions.style.display = "none";
      }
    }
  });
}

function initializeComparisonPlayerSearch() {
  setupComparisonPlayerSearch(1);
  setupComparisonPlayerSearch(2);
  updateComparisonSearchButton();
}
if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeComparisonPlayerSearch
  );
} else {
  initializeComparisonPlayerSearch();
}


async function compareSelectedPlayers() {
  const button = document.getElementById(
    "comparePlayersButton"
  );
  const results = document.getElementById(
    "playerComparisonResults"
  );
  if (
    !comparisonSelectedPlayer1 ||
    !comparisonSelectedPlayer2
  ) {
    showComparisonSearchMessage(
      "Search for and select two players first."
    );
    return;
  }
  if (
    String(comparisonSelectedPlayer1.id) ===
    String(comparisonSelectedPlayer2.id)
  ) {
    showComparisonSearchMessage(
      "Please select two different players."
    );
    return;
  }
  if (button) {
    button.disabled = true;
    button.textContent = "Comparing...";
  }
  clearComparisonSearchMessage();
  if (results) {
    results.innerHTML = "";
    results.style.display = "none";
  }
  try {
    const params = new URLSearchParams({
      player1_id: comparisonSelectedPlayer1.id,
      player2_id: comparisonSelectedPlayer2.id
    });
    const response = await apiRequest(
      `${API}/players/head-to-head?${params.toString()}`,
      {
        headers: {
          Authorization: getToken()
        }
      },
      () => compareSelectedPlayers()
    );
    if (!response) {
      throw new Error(
        "Unable to connect to the server."
      );
    }
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(
        data.message || "Failed to compare players."
      );
    }
    renderPlayerComparisonResults(data);
  } catch (error) {
    showComparisonSearchMessage(
      error.message || "Failed to compare players."
    );
  } finally {
    if (button) {
      button.textContent = "Compare Players";
      updateComparisonSearchButton();
    }
  }
}

function comparisonResultsNumber(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ?
    number.toLocaleString() :
    "0";
}

function comparisonResultsPercentage(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ?
    `${number.toFixed(1)}%` :
    "0.0%";
}

function renderComparisonCareerStats(stats = {}) {
  const items = [
    ["Matches Played", stats.played],
    ["Wins", stats.wins],
    ["Draws", stats.draws],
    ["Losses", stats.losses],
    ["Goals Scored", stats.goals_scored],
    ["Goals Conceded", stats.goals_conceded],
    ["Goal Difference", stats.goal_difference],
    ["Win Rate", comparisonResultsPercentage(stats.win_percentage)]
  ];
  return `
    <div class="comparison-stat-grid">
      ${items.map(([label, value]) => `
        <div class="comparison-stat-item">
          <span class="comparison-stat-label">
            ${comparisonResultsEscape(label)}
          </span>
          <span class="comparison-stat-value">
            ${comparisonResultsEscape(
              value ?? 0
            )}
          </span>
        </div>
      `).join("")}
    </div>
  `;
}

function renderComparisonPlayerResultCard(player, label) {
  const stats = player.career_stats || {};
  return `
    <div class="comparison-player-card">
      <div class="comparison-results-heading">
        ${comparisonResultsEscape(label)}
      </div>
      <h3>
        ${comparisonResultsEscape(player.username)}
      </h3>
      <div class="comparison-player-rating">
        ${comparisonResultsNumber(player.rating)}
        <span>Current Rating</span>
      </div>
      <div class="comparison-stat-grid">
        <div class="comparison-stat-item">
          <span class="comparison-stat-label">
            Highest Rating
          </span>
          <span class="comparison-stat-value">
            ${comparisonResultsNumber(player.highest_rating)}
          </span>
        </div>
        <div class="comparison-stat-item">
          <span class="comparison-stat-label">
            Highest Rank
          </span>
          <span class="comparison-stat-value">
            ${
              player.highest_rank == null ||
              Number(player.highest_rank) === 0
                ? "N/A"
                : `#${comparisonResultsNumber(player.highest_rank)}`
            }
          </span>
        </div>
        <div class="comparison-stat-item">
          <span class="comparison-stat-label">
            Trophies Won
          </span>
          <span class="comparison-stat-value">
            ${comparisonResultsNumber(player.trophies_won)}
          </span>
        </div>
      </div>
      <h4>Career Statistics</h4>
      ${renderComparisonCareerStats(stats)}
    </div>
  `;
}

function comparisonResultsDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}


function renderPlayerComparisonResults(data) {
  const results = document.getElementById(
    "playerComparisonResults"
  );
  if (!results) {
    throw new Error(
      "Player comparison results container was not found."
    );
  }
  const player1 = data.players?.player1;
  const player2 = data.players?.player2;
  const headToHead = data.head_to_head || {};
  if (!player1 || !player2) {
    throw new Error(
      "The server did not return both players."
    );
  }
  results.innerHTML = `
    <div class="comparison-results-heading">
      Player Comparison
    </div>
    <div class="comparison-player-cards">
      ${renderComparisonPlayerResultCard(
        player1,
        "Player 1"
      )}
      ${renderComparisonPlayerResultCard(
        player2,
        "Player 2"
      )}
    </div>
    <h3 class="comparison-results-heading">
      Head-to-Head Record
    </h3>
    <div class="comparison-h2h-summary">
      <div class="comparison-h2h-item">
        <span>
          ${comparisonResultsEscape(player1.username)} Wins
        </span>
        <strong>
          ${comparisonResultsNumber(headToHead.player1_wins)}
        </strong>
      </div>
      <div class="comparison-h2h-item">
        <span>Draws</span>
        <strong>
          ${comparisonResultsNumber(headToHead.draws)}
        </strong>
      </div>
      <div class="comparison-h2h-item">
        <span>
          ${comparisonResultsEscape(player2.username)} Wins
        </span>
        <strong>
          ${comparisonResultsNumber(headToHead.player2_wins)}
        </strong>
      </div>
      <div class="comparison-h2h-item">
        <span>Total Matches</span>
        <strong>
          ${comparisonResultsNumber(headToHead.total_matches)}
        </strong>
      </div>
    </div>
    <div class="comparison-results-heading">
      Recent Head-to-Head Matches
    </div>
    ${renderComparisonRecentMatches(
      data.recent_matches,
      player1,
      player2
    )}
  `;
  results.style.display = "block";
  results.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function initializeComparePlayersButton() {
  const button = document.getElementById(
    "comparePlayersButton"
  );
  if (
    !button ||
    button.dataset.compareInitialized === "true"
  ) {
    return;
  }
  button.addEventListener(
    "click",
    compareSelectedPlayers
  );
  button.dataset.compareInitialized = "true";
  updateComparisonSearchButton();
}
if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeComparePlayersButton
  );
} else {
  initializeComparePlayersButton();
}



function showSeasonKeyInputModal() {
  if (getCurrentUser()?.role !== "admin") {
    showAlert("Only administrators can end a season.");
    return;
  }
  const modal = document.getElementById("seasonKeyModal");
  const input = document.getElementById("seasonKeyInput");
  if (!modal || !input) {
    showAlert("Season input modal could not be found.");
    return;
  }
  input.value = "";
  modal.style.display = "flex";
  setTimeout(() => input.focus(), 100);
}

function closeSeasonKeyInputModal() {
  const modal = document.getElementById("seasonKeyModal");
  if (modal) {
    modal.style.display = "none";
  }
}

function submitSeasonKey() {
  const input = document.getElementById("seasonKeyInput");
  const button = document.getElementById("submitSeasonKeyBtn");
  if (!input) {
    showAlert("Season input field could not be found.");
    return;
  }
  const seasonKey = input.value.trim();
  if (!seasonKey) {
    showAlert("Please enter a valid  season.");
    input.focus();
    return;
  }
  if (seasonKey.length > 100) {
    showAlert("The season key cannot exceed 100 characters.");
    input.focus();
    return;
  }
  if (button?.disabled) {
    return;
  }
  closeSeasonKeyInputModal();
  showConfirmModal(
    `End season "${seasonKey}"?\n\n` +
    "This action will:\n" +
    "• Save players' highest ratings.\n" +
    "• Update their highest career ranks where appropriate.\n" +
    "• Reset all users' current ratings to 1500.\n\n" +
    "Only proceed when the season is ready to end.",
    "End Season",
    "Cancel"
  );
  confirmYes = () => {
    closeConfirmModal();
    sendEndSeasonRequest(seasonKey);
  };
  confirmNo = () => {
    closeConfirmModal();
  };
}
async function sendEndSeasonRequest(seasonKey) {
  if (getCurrentUser()?.role !== "admin") {
    showAlert("Only administrators can end a season.");
    return;
  }
  const button = document.getElementById("endSeasonRatingsBtn");
  if (button?.disabled) {
    return;
  }
  const token = getToken();
  if (!token) {
    showAlert("Please log in again to continue.");
    return;
  }
  const originalText = button?.textContent;
  try {
    if (button) {
      button.disabled = true;
      button.textContent = "Ending Season...";
    }
    const res = await apiRequest(
      `${API}/admin/ratings/end-season`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token
        },
        body: JSON.stringify({
          seasonKey: seasonKey
        })
      },
      () => sendEndSeasonRequest(seasonKey)
    );
    if (!res) {
      return;
    }
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(
        result.message || "Failed to end the season."
      );
    }
    showAlert(
      `${result.message}\n\n` +
      `Season: ${result.seasonKey}\n` +
      `Initial rating: ${result.initialRating}\n` +
      `Users updated: ${result.usersUpdated ?? "N/A"}\n` +
      `Ratings reset: ${result.ratingsReset ? "Yes" : "No"}`
    );
  } catch (error) {
    console.error("End season ratings error:", error);
    showAlert(
      error.message || "Failed to process season ending."
    );
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalText || "End Season";
    }
  }
}



function updateChampionsLeagueSetupOptions(teamCount) {
  const directSelect =
    document.getElementById("directQualifiers");
  
  const opponentsSelect =
    document.getElementById("opponentsPerTeam");
  
  const playoffEndSelect =
    document.getElementById("playoffEndPosition");
  
  const startInput =
    document.getElementById("playoffStartPosition");
  
  if (
    !directSelect ||
    !opponentsSelect ||
    !playoffEndSelect ||
    !startInput
  ) {
    return;
  }
  
  const count = Math.max(
    0,
    Math.min(30, Math.floor(Number(teamCount) || 0))
  );
  
  const previousDirect = directSelect.value;
  const previousOpponents = opponentsSelect.value;
  const previousEnd = playoffEndSelect.value;
  
  directSelect.innerHTML =
    "Select direct qualifiers";
  
  for (let i = 1; i <= 20; i++) {
    const option = new Option(
      `${i} team${i === 1 ? "" : "s"}`,
      String(i)
    );
    
    option.disabled = i >= count;
    directSelect.add(option);
  }
  
  directSelect.value =
    previousDirect &&
    Number(previousDirect) < count ?
    previousDirect :
    "";
  
  opponentsSelect.innerHTML = "";
  
  if (count >= 2) {
    for (let i = 1; i < count; i++) {
      opponentsSelect.add(
        new Option(
          `${i} round${i === 1 ? "" : "s"}`,
          String(i)
        )
      );
    }
  } else {
    opponentsSelect.add(
      new Option("No teams available", "")
    );
  }
  
  opponentsSelect.value =
    previousOpponents &&
    Number(previousOpponents) < count ?
    previousOpponents :
    count >= 2 ?
    String(Math.min(3, count - 1)) :
    "";
  
  playoffEndSelect.innerHTML =
    "Select playoff ending position";
  
  for (let i = 2; i <= count; i++) {
    playoffEndSelect.add(
      new Option(`Position ${i}`, String(i))
    );
  }
  
  playoffEndSelect.value = previousEnd;
  
  updateChampionsLeaguePlayoffPositions();
}

function updateChampionsLeaguePlayoffPositions() {
  const directSelect =
    document.getElementById("directQualifiers");
  
  const startInput =
    document.getElementById("playoffStartPosition");
  
  const endSelect =
    document.getElementById("playoffEndPosition");
  
  if (!directSelect || !startInput || !endSelect) {
    return;
  }
  
  const directQualifiers =
    Number(directSelect.value);
  
  const teamCount =
    endSelect.options.length - 1;
  
  startInput.value =
    directQualifiers > 0 ?
    directQualifiers + 1 :
    "";
  
  for (const option of endSelect.options) {
    if (!option.value) continue;
    
    const position = Number(option.value);
    const playoffTeamCount =
      position - directQualifiers;
    const knockoutSize =
      directQualifiers +
      playoffTeamCount / 2;
    const validKnockoutSize = [2, 4, 8, 16, 32].includes(knockoutSize);
    
    option.disabled = !directQualifiers ||
      position > teamCount ||
      playoffTeamCount < 2 ||
      playoffTeamCount % 2 !== 0 ||
      !validKnockoutSize;
  }
  
  if (
    endSelect.selectedOptions[0]?.disabled
  ) {
    endSelect.value = "";
  }
}





async function registerForSeason(tournamentId) {
  if (!tournamentId || loading) return;
  
  const season = seasons.find(
    item =>
    String(item.tournament_id) === String(tournamentId)
  );
  
  if (!season) {
    showAlert(
      "This season is no longer available.",
      
    );
    return;
  }
  
  const modal = document.getElementById(
    "srPaymentMethodModal"
  );
  
  const description = document.getElementById(
    "srPaymentMethodDescription"
  );
  
  if (!modal || !description) {
    showAlert(
      "Payment options are unavailable. Please refresh the page.",
      
    );
    return;
  }
  
  selectedSeasonForPayment = season;
  
  description.textContent =
    `${season.competition_name || "Competition"} · ` +
    `Season ${season.season ?? "N/A"} · ` +
    `Total: ${formatMoney(season.total_amount)}`;
  
  const consent = document.getElementById("srPaymentConsent");

if (consent) {
  consent.checked = false;
}

updatePaymentConsent();
  modal.hidden = false;
}

async function verifyPayment(reference, showResultAlert = false) {
  if (!reference) {
    if (showResultAlert) {
      showAlert("Payment reference is missing.");
    } else {
      showAlert("Payment reference is missing.", "error");
    }
    return;
  }
  if (loading) return;
  loading = true;
  try {
    const token = getToken();
    if (!token) {
      throw new Error("Please log in to verify your payment.");
    }
    const res = await apiRequest(
      `${API}/season-registrations/verify?reference=${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: {
          Authorization: token
        }
      },
      () => verifyPayment(reference, showResultAlert)
    );
    if (!res) return;
    const response = await res.json();
    if (!res.ok || !response.success) {
      throw new Error(
        response.message || "Payment verification failed."
      );
    }
    
    loading = false;
    await loadSeasonRegistrationData();
    loading = true;
    
    if (showResultAlert) {
      showAlert(
        "Payment verified successfully. Your season registration is confirmed."
      );
    } else {
      showActionModal(
        "Payment verified successfully. Your season registration is confirmed.",
        "success"
      );
    }
  } catch (error) {
    console.error("Payment verification error:", error);
    const message =
      error.message ||
      "We couldn't confirm your payment yet. Check your registrations again.";
    if (showResultAlert) {
      showAlert(message);
    } else {
      showAlert(message);
    }
  } finally {
    loading = false;
    renderSeasonRegistration();
  }
}

function handlePaymentReturn() {
  const url = new URL(window.location.href);
  const status = url.searchParams.get("status");
  const reference =
    url.searchParams.get("tx_ref") ||
    url.searchParams.get("reference");
  if (!url.searchParams.has("status") &&
    !url.searchParams.has("tx_ref") &&
    !url.searchParams.has("reference") &&
    !url.searchParams.has("transaction_id")) {
    return false;
  }
  url.searchParams.delete("status");
  url.searchParams.delete("tx_ref");
  url.searchParams.delete("reference");
  url.searchParams.delete("transaction_id");
  window.history.replaceState({}, "", url);
  if (status === "cancelled") {
    showAlert("Payment was cancelled. You can try registering again.");
    return true;
  }
  if (status === "failed") {
    showAlert("Payment failed. Please try again.");
    return true;
  }
  if (!reference) {
    showAlert(
      "You have returned from payment, but the payment reference is missing. Check your registrations to confirm your payment."
    );
    return true;
  }
  verifyPayment(reference, true);
  return true;
}

function formatMoney(amount) {
  return `₦${Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function bindSeasonRegistrationEvents() {
  const page = document.getElementById(
    "seasonRegistrationApp"
  );
  
  const adminReviewsList = document.getElementById(
    "srAdminReviewsList"
  );
  
  const receiptModal = document.getElementById(
    "srReceiptModal"
  );
  
  const receiptClose = document.getElementById(
    "srReceiptClose"
  );
  
  const receiptImage = document.getElementById(
    "srReceiptImage"
  );
  
  function closeReceiptModal() {
    if (!receiptModal) return;
    
    receiptModal.hidden = true;
    
    if (receiptImage) {
      receiptImage.onload = null;
      receiptImage.onerror = null;
      receiptImage.removeAttribute("src");
    }
    
    document.body.style.overflow = "";
  }
  
  if (page) {
    const backButton = document.getElementById("srBack");
    const refreshButton = document.getElementById("srRefresh");
    const list = document.getElementById("srList");
    const paymentConsent = document.getElementById(
  "srPaymentConsent"
);

if (paymentConsent) {
  paymentConsent.onchange = updatePaymentConsent;
}
    const paymentMethodClose = document.getElementById(
      "srPaymentMethodClose"
    );
    
    const flutterwaveButton = document.getElementById(
      "srChooseFlutterwave"
    );
    
    const bankTransferButton = document.getElementById(
      "srChooseBankTransfer"
    );
    
    const bankTransferClose = document.getElementById(
      "srBankClose"
    );
    
    const bankTransferForm = document.getElementById(
      "srBankTransferForm"
    );
    
    const paymentProofInput = document.getElementById(
      "srPaymentProof"
    );
    
    const copyAccountButton = document.getElementById(
      "srCopyAccount"
    );
    
    if (backButton) {
      backButton.onclick = closeSeasonRegistration;
    }
    
    if (refreshButton) {
      refreshButton.onclick = () => {
        if (currentView === "admin-reviews") {
          loadPendingBankTransfers();
        } else {
          loadSeasonRegistrationData();
        }
      };
    }
    
    page.querySelectorAll("[data-view]").forEach(button => {
      button.onclick = () => {
        currentView = button.dataset.view;
        
        renderSeasonRegistration();
        
        bindSeasonRegistrationEvents();
        
        if (currentView === "admin-reviews") {
          loadPendingBankTransfers();
        }
      };
    });
    
    if (list) {
      list.onclick = event => {
        const button = event.target.closest(
          "[data-register-season]"
        );
        
        if (!button || button.disabled) return;
        
        registerForSeason(
          button.dataset.registerSeason
        );
      };
    }
    
    if (paymentMethodClose) {
      paymentMethodClose.onclick =
        closePaymentMethodModal;
    }
    
    if (flutterwaveButton) {
      flutterwaveButton.onclick =
        continueWithFlutterwave;
    }
    
    if (bankTransferButton) {
      bankTransferButton.onclick =
        openSelectedSeasonBankTransfer;
    }
    
    if (bankTransferClose) {
      bankTransferClose.onclick =
        closeBankTransferModal;
    }
    
    if (bankTransferForm) {
      bankTransferForm.onsubmit =
        submitBankTransferReceipt;
    }
    
    if (paymentProofInput) {
      paymentProofInput.onchange =
        previewBankTransferReceipt;
    }
    
    if (copyAccountButton) {
      copyAccountButton.onclick = async () => {
        const accountNumber = document.getElementById(
          "srBankAccountNumber"
        )?.textContent?.trim();
        
        if (
          !accountNumber ||
          accountNumber === "Loading..." ||
          accountNumber === "Not configured"
        ) {
          showBankTransferMessage(
            "Account number is not available yet."
          );
          return;
        }
        
        try {
          await navigator.clipboard.writeText(
            accountNumber
          );
          
          showBankTransferMessage(
            "Account number copied.",
            "success"
          );
        } catch (error) {
          showBankTransferMessage(
            "Unable to copy automatically. Please copy the account number manually."
          );
        }
      };
    }
  }
  
  if (adminReviewsList) {
    adminReviewsList.onclick = async event => {
      const retryButton = event.target.closest(
        "[data-retry-bank-transfers], #srRetryAdminReviews"
      );
      
      if (retryButton) {
        await loadPendingBankTransfers();
        return;
      }
      
      const receiptButton = event.target.closest(
        "[data-view-receipt]"
      );
      
      if (receiptButton) {
        const receiptUrl =
          receiptButton.dataset.viewReceipt;
        
        if (!receiptUrl || !receiptModal || !receiptImage) {
          showMessage(
            "The payment receipt or receipt viewer is unavailable.",
            "error"
          );
          return;
        }
        
        receiptModal.hidden = false;
        document.body.style.overflow = "hidden";
        
        receiptImage.onload = null;
        receiptImage.onerror = null;
        receiptImage.removeAttribute("src");
        
        receiptImage.onerror = () => {
          receiptImage.onerror = null;
          
          showMessage(
            "The receipt image could not be loaded. Check whether the stored receipt URL is valid and publicly accessible.",
            "error"
          );
        };
        
        receiptImage.src = receiptUrl;
        
        return;
      }
      
      const button = event.target.closest(
        "[data-review-payment]"
      );
      
      if (!button || button.disabled) return;
      
      const registrationId =
        button.dataset.registrationId;
      
      const decision =
        button.dataset.reviewPayment;
      
      if (!registrationId) {
        console.error(
          "Missing registration ID on review button:",
          button
        );
        
        showMessage(
          "This payment has no registration ID. Refresh the list and try again.",
          "error"
        );
        
        return;
      }
      
      await reviewBankTransfer(
        registrationId,
        decision
      );
    };
  }
  
  if (receiptClose) {
    receiptClose.onclick = closeReceiptModal;
  }
  
  if (receiptModal) {
    receiptModal.onclick = event => {
      if (event.target === receiptModal) {
        closeReceiptModal();
      }
    };
  }
  
  document.onkeydown = event => {
    if (
      event.key === "Escape" &&
      receiptModal &&
      !receiptModal.hidden
    ) {
      closeReceiptModal();
    }
  };
}

function updatePaymentConsent() {
  const checkbox = document.getElementById("srPaymentConsent");
  const flutterwave = document.getElementById("srChooseFlutterwave");
  const bankTransfer = document.getElementById("srChooseBankTransfer");
  
  const accepted = checkbox?.checked === true;
  
  if (flutterwave) flutterwave.disabled = !accepted;
  if (bankTransfer) bankTransfer.disabled = !accepted;
}
function showMessage(message) {
  showAlert(message)
  return;
}
let selectedSeasonForPayment = null;
let currentView = "available";
let seasons = [];
let registrations = [];
let loading = false;
let seasonRegistrationError = "";
let bankTransferSeason = null;
let bankTransferSubmitting = false;
let pendingBankTransfers = [];
let pendingBankTransfersLoading = false;
let pendingBankTransfersError = "";

async function loadPendingBankTransfers() {
  if (pendingBankTransfersLoading) return;
  pendingBankTransfersLoading = true;
  pendingBankTransfersError = "";
  renderAdminBankTransfers();
  try {
    const token = getToken();
    if (!token) {
      throw new Error("Please log in to continue.");
    }
    const response = await apiRequest(
      `${API}/season-registrations/bank-transfer/pending`,
      {
        method: "GET",
        headers: {
          Authorization: token
        }
      }
    );
    if (!response) return;
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(
        result.message ||
        "Unable to load pending bank transfers."
      );
    }
    pendingBankTransfers = Array.isArray(result.transfers) ?
      result.transfers : [];
  } catch (error) {
    console.error("Pending bank transfers error:", error);
    pendingBankTransfersError =
      error.message ||
      "Unable to load pending bank transfers.";
  } finally {
    pendingBankTransfersLoading = false;
    renderAdminBankTransfers();
  }
}

function renderAdminBankTransfers() {
  const list = document.getElementById(
    "srAdminReviewsList"
  );
  
  const count = document.getElementById(
    "srPendingReviewCount"
  );
  
  if (!list) return;
  
  if (count) {
    count.textContent = pendingBankTransfers.length;
    count.hidden = pendingBankTransfers.length === 0;
  }
  
  if (pendingBankTransfersLoading) {
    list.innerHTML = `
      <div class="sr-empty">
        <p>Loading pending bank transfers...</p>
      </div>
    `;
    return;
  }
  
  if (pendingBankTransfersError) {
    list.innerHTML = `
      <div class="sr-empty">
        <h3>Unable to load submissions</h3>
        <p>${escapeHtml(pendingBankTransfersError)}</p>
        <button
          type="button"
          class="sr-register-btn"
          data-retry-bank-transfers
        >
          Try Again
        </button>
      </div>
    `;
    return;
  }
  
  if (!pendingBankTransfers.length) {
    list.innerHTML = `
      <div class="sr-empty">
        <h3>No pending payments</h3>
        <p>New bank transfer submissions will appear here.</p>
      </div>
    `;
    return;
  }
  
  list.innerHTML = pendingBankTransfers.map(transfer => {
    const registrationId =
      transfer.registration_id ?? transfer.id ?? "";
    
    return `
      <article class="sr-season-card">
        <div class="sr-season-info">
          <p class="sr-competition-name">
            ${escapeHtml(
              transfer.tournament_name ||
              "Season Registration"
            )}
          </p>

          <p>
            <strong>Season:</strong>
            ${escapeHtml(
              String(transfer.season ?? "N/A")
            )}
          </p>

          <p>
            <strong>Player:</strong>
            ${escapeHtml(
              transfer.username || "Unknown"
            )}
          </p>

          <p>
            <strong>Email:</strong>
            ${escapeHtml(
              transfer.email || "Not available"
            )}
          </p>

          <p>
            <strong>Payment Reference:</strong>
            ${escapeHtml(
              transfer.payment_reference || "N/A"
            )}
          </p>
        </div>

        <div class="sr-fees">
          <div>
            <span>Registration fee</span>
            <strong>
              ${formatMoney(transfer.league_entry_fee)}
            </strong>
          </div>

          <div>
            <span>Admin fee</span>
            <strong>
              ${formatMoney(transfer.admin_fee)}
            </strong>
          </div>

          <div class="sr-total">
            <span>Total</span>
            <strong>
              ${formatMoney(transfer.total_amount)}
            </strong>
          </div>
        </div>

        ${
          transfer.payment_proof_url
            ? `
              <button
                type="button"
                class="sr-register-btn"
                data-view-receipt="${escapeHtml(
                  transfer.payment_proof_url
                )}"
              >
                View Payment Receipt
              </button>
            `
            : `
              <p class="sr-message error">
                No receipt image is available.
              </p>
            `
        }

        <div class="sr-admin-review-actions">
          <button
            type="button"
            class="sr-register-btn"
            data-review-payment="approve"
            data-registration-id="${escapeHtml(
              String(registrationId)
            )}"
          >
            Approve Payment
          </button>

          <button
            type="button"
            class="sr-review-reject"
            data-review-payment="reject"
            data-registration-id="${escapeHtml(
              String(registrationId)
            )}"
          >
            Reject Payment
          </button>
        </div>
      </article>
    `;
  }).join("");
  
  bindSeasonRegistrationEvents();
}


function closePaymentMethodModal() {
  const modal = document.getElementById(
    "srPaymentMethodModal"
  );
  
  if (modal) {
    modal.hidden = true;
  }
  
  selectedSeasonForPayment = null;
}

function continueWithFlutterwave() {
  
  if (!selectedSeasonForPayment) {
    showMessage(
      "Please select a season first.",
      "error"
    );
    return;
  }
  
  if (true) {
    showAlert(
      "Flutterwave payment is currently unavailable. Please use Bank Transfer instead."
    );
    return;
  }
  
  const tournamentId =
    selectedSeasonForPayment.tournament_id;
  
  closePaymentMethodModal();
  
  selectedSeasonForPayment = null;
  
  startFlutterwavePayment(tournamentId);
}

function openSelectedSeasonBankTransfer() {
  if (!selectedSeasonForPayment) {
    showMessage(
      "Please select a season first.",
      "error"
    );
    return;
  }
  const season = selectedSeasonForPayment;
  closePaymentMethodModal();
  openBankTransferModal(season);
}

function closeBankTransferModal() {
  const modal = document.getElementById(
    "srBankTransferModal"
  );
  
  if (modal) {
    modal.hidden = true;
  }
  
  bankTransferSeason = null;
  bankTransferSubmitting = false;
  
  const form = document.getElementById(
    "srBankTransferForm"
  );
  
  if (form) {
    form.reset();
  }
  
  const preview = document.getElementById(
    "srPaymentProofPreview"
  );
  
  if (preview) {
    preview.removeAttribute("src");
    preview.hidden = true;
  }
  
  const message = document.getElementById(
    "srBankMessage"
  );
  
  if (message) {
    message.textContent = "";
    message.hidden = true;
    message.className = "sr-message";
  }
}

async function openBankTransferModal(season) {
  if (!season || loading || bankTransferSubmitting) {
    return;
  }
  if (!getToken()) {
    showMessage("Please log in to continue.", "error");
    return;
  }
  bankTransferSeason = season;
  const modal = document.getElementById(
    "srBankTransferModal"
  );
  const competition = document.getElementById(
    "srBankCompetition"
  );
  const bankName = document.getElementById(
    "srBankName"
  );
  const accountName = document.getElementById(
    "srBankAccountName"
  );
  const accountNumber = document.getElementById(
    "srBankAccountNumber"
  );
  const total = document.getElementById(
    "srBankTotal"
  );
  const form = document.getElementById(
    "srBankTransferForm"
  );
  const preview = document.getElementById(
    "srPaymentProofPreview"
  );
  const message = document.getElementById(
    "srBankMessage"
  );
  if (
    !modal ||
    !competition ||
    !bankName ||
    !accountName ||
    !accountNumber ||
    !total
  ) {
    console.error("Bank transfer modal elements are missing.");
    return;
  }
  competition.textContent =
    season.tournament_name ||
    season.name ||
    "Season Registration";
  total.textContent = formatMoney(
    Number(season.registration_fee || season.league_entry_fee || 0) +
    Number(season.admin_fee || 0)
  );
  bankName.textContent = "Loading...";
  accountName.textContent = "Loading...";
  accountNumber.textContent = "Loading...";
  if (form) {
    form.reset();
  }
  if (preview) {
    preview.src = "";
    preview.hidden = true;
  }
  if (message) {
    message.textContent = "";
    message.hidden = true;
  }
  modal.hidden = false;
  try {
    const response = await apiRequest(
      `${API}/season-registrations/bank-transfer/details`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${getToken()}`
        }
      }
    );
    const result =
      typeof response.json === "function" ?
      await response.json() :
      response;
    if (
      response.ok === false ||
      !result.success ||
      !result.bank_details
    ) {
      throw new Error(
        result.message ||
        "Unable to load bank transfer details."
      );
    }
    bankName.textContent =
      result.bank_details.bank_name;
    accountName.textContent =
      result.bank_details.account_name;
    accountNumber.textContent =
      result.bank_details.account_number;
  } catch (error) {
    console.error("Bank transfer details error:", error);
    showBankTransferMessage(
      error.message ||
      "Unable to load bank details. Please try again.",
      "error"
    );
  }
}

function showBankTransferMessage(
  message,
  type = "error"
) {
  const element = document.getElementById(
    "srBankMessage"
  );
  
  if (!element) {
    return;
  }
  
  element.textContent = message;
  element.hidden = false;
  element.className = `sr-message ${type}`;
}

function previewBankTransferReceipt() {
  const input = document.getElementById("srPaymentProof");
  const preview = document.getElementById("srPaymentProofPreview");
  
  const file = input.files?.[0];
  
  preview.innerHTML = "";
  
  if (!file) return;
  
  if (!file.type.startsWith("image/")) {
    showMessage("Please select a valid image.", "error");
    input.value = "";
    return;
  }
  
  const reader = new FileReader();
  
  reader.onload = e => {
    preview.innerHTML = `
      <img
        src="${e.target.result}"
        alt="Receipt preview"
        style="max-width:100%; max-height:250px; object-fit:contain;"
      >
    `;
  };
  
  reader.readAsDataURL(file);
}


function readImageAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = () => {
      if (
        typeof reader.result !== "string" ||
        !reader.result.startsWith("data:image/")
      ) {
        reject(
          new Error(
            "The selected file is not a valid image."
          )
        );
        
        return;
      }
      
      resolve(reader.result);
    };
    
    reader.onerror = () => {
      reject(
        new Error(
          "Unable to read the receipt image."
        )
      );
    };
    
    reader.readAsDataURL(file);
  });
}
async function submitBankTransferReceipt(event) {
  event.preventDefault();
  if (bankTransferSubmitting) {
    return;
  }
  if (!bankTransferSeason) {
    showBankTransferMessage(
      "Please select a season and try again."
    );
    return;
  }
  const input = document.getElementById(
    "srPaymentProof"
  );
  const submitButton = document.getElementById(
    "srSubmitBankTransfer"
  );
  const file = input?.files?.[0];
  if (!file) {
    showBankTransferMessage(
      "Please select your payment receipt image."
    );
    return;
  }
  if (!file.type.startsWith("image/")) {
    showBankTransferMessage(
      "Please select a valid image."
    );
    return;
  }
  const token = getToken();
  if (!token) {
    showBankTransferMessage(
      "Please log in to submit your receipt."
    );
    return;
  }
  bankTransferSubmitting = true;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Compressing Receipt...";
  }
  try {
    const image = await fileToBase64(file);
    if (submitButton) {
      submitButton.textContent = "Submitting Receipt...";
    }
    const response = await apiRequest(
      `${API}/season-registrations/bank-transfer/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token
        },
        body: JSON.stringify({
          tournament_id: bankTransferSeason.tournament_id,
          payment_proof_image: image
        })
      },
      () => submitBankTransferReceipt(event)
    );
    if (!response) {
      return;
    }
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(
        result.message ||
        "Unable to submit your payment receipt."
      );
    }
    closeBankTransferModal();
    showMessage(
      result.message ||
      "Receipt submitted successfully. Your payment is awaiting admin review.",
      "success"
    );
    currentView = "mine";
    await loadSeasonRegistrationData();
  } catch (error) {
    console.error(
      "Bank transfer receipt submission error:",
      error
    );
    showBankTransferMessage(
      error.message ||
      "Unable to submit your receipt. Please try again."
    );
  } finally {
    bankTransferSubmitting = false;
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent =
        "Submit Payment Receipt";
    }
  }
}
async function startFlutterwavePayment(tournamentId) {
  if (loading) return;
  
  loading = true;
  clearMessage();
  renderSeasonRegistration();
  
  try {
    const token = getToken();
    
    if (!token) {
      throw new Error(
        "Please log in to register for a season."
      );
    }
    
    const res = await apiRequest(
      `${API}/season-registrations/pay`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token
        },
        body: JSON.stringify({
          tournament_id: tournamentId
        })
      },
      () => startFlutterwavePayment(tournamentId)
    );
    
    if (!res) return;
    
    const response = await res.json();
    
    if (
      !res.ok ||
      !response.success ||
      !response.checkout_url
    ) {
      throw new Error(
        response.message ||
        "Unable to initialize payment."
      );
    }
    
    window.location.href = response.checkout_url;
  } catch (error) {
    console.error(
      "Season registration payment error:",
      error
    );
    
    showMessage(
      error.message ||
      "Unable to start payment. Please try again.",
      "error"
    );
  } finally {
    loading = false;
    renderSeasonRegistration();
  }
}
async function loadSeasonRegistrationData() {
  if (loading) return;
  loading = true;
  seasonRegistrationError = "";
  renderSeasonRegistration();
  try {
    const token = getToken();
    if (!token) {
      throw new Error("Please log in to view season registrations.");
    }
    const [seasonsResponse, registrationsResponse] = await Promise.all([
      apiRequest(
        `${API}/season-registrations/available`,
        {
          method: "GET",
          headers: {
            Authorization: token
          }
        },
        () => loadSeasonRegistrationData()
      ),
      apiRequest(
        `${API}/season-registrations/my`,
        {
          method: "GET",
          headers: {
            Authorization: token
          }
        },
        () => loadSeasonRegistrationData()
      )
    ]);
    if (!seasonsResponse || !registrationsResponse) return;
    const [seasonsResult, registrationsResult] = await Promise.all([
      seasonsResponse.json(),
      registrationsResponse.json()
    ]);
    if (!seasonsResponse.ok || !seasonsResult.success) {
      throw new Error(
        seasonsResult.message || "Unable to load available seasons."
      );
    }
    if (!registrationsResponse.ok || !registrationsResult.success) {
      throw new Error(
        registrationsResult.message || "Unable to load your registrations."
      );
    }
    seasons = Array.isArray(seasonsResult.seasons) ?
      seasonsResult.seasons : [];
    registrations = Array.isArray(registrationsResult.registrations) ?
      registrationsResult.registrations : [];
  } catch (error) {
    console.error("Season registration error:", error);
    seasonRegistrationError =
      error.message || "Unable to load season registration data.";
  } finally {
    loading = false;
    renderSeasonRegistration();
  }
}

function renderSeasonRegistration() {
  const root = document.getElementById(
    "seasonRegistrationApp"
  );
  if (!root) return;
  const availableCount = document.getElementById(
    "srAvailableCount"
  );
  const registrationCount = document.getElementById(
    "srRegistrationCount"
  );
  const sectionTitle = document.getElementById(
    "srSectionTitle"
  );
  const sectionDescription = document.getElementById(
    "srSectionDescription"
  );
  const message = document.getElementById(
    "srMessage"
  );
  const list = document.getElementById(
    "srList"
  );
  const adminList = document.getElementById(
    "srAdminReviewsList"
  );
  if (availableCount) {
    availableCount.textContent = seasons.length;
  }
  if (registrationCount) {
    registrationCount.textContent = registrations.length;
  }
  root.querySelectorAll("[data-view]").forEach(button => {
    const active = button.dataset.view === currentView;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const isAvailable = currentView === "available";
  const isAdminReviews = currentView === "admin-reviews";
  if (list) {
    list.hidden = isAdminReviews;
  }
  if (adminList) {
    adminList.hidden = !isAdminReviews;
  }
  if (sectionTitle) {
    sectionTitle.textContent =
      isAvailable ?
      "Open for registration" :
      isAdminReviews ?
      "Pending Bank Transfers" :
      "My Registrations";
  }
  if (sectionDescription) {
    sectionDescription.textContent =
      isAvailable ?
      "Choose a competition to get started." :
      isAdminReviews ?
      "Review payment receipts and confirm bank transfers." :
      "Track your season registrations and payments.";
  }
  if (message) {
    message.textContent = seasonRegistrationError;
    message.hidden = !seasonRegistrationError;
    message.className = seasonRegistrationError ?
      "sr-message error" :
      "sr-message";
  }
  if (isAdminReviews) {
    renderAdminBankTransfers();
    return;
  }
  if (!list) return;
  if (loading) {
    list.innerHTML = `
      <div class="sr-empty">
        <p>Loading season registrations...</p>
      </div>
    `;
    return;
  }
  if (seasonRegistrationError) {
    list.innerHTML = `
      <div class="sr-empty">
        <h3>Unable to load registrations</h3>
        <p>${escapeHtml(seasonRegistrationError)}</p>
        <button type="button" id="srRetry">
          Try Again
        </button>
      </div>
    `;
    document.getElementById("srRetry").onclick =
      loadSeasonRegistrationData;
    return;
  }
  if (isAvailable) {
    renderAvailableSeasons(list);
  } else {
    renderMySeasonRegistrations(list);
  }
}


function renderAvailableSeasons(list) {
  if (!seasons.length) {
    list.innerHTML = `
      <div class="sr-empty">
        <h3>No seasons available</h3>
        <p>There are currently no seasons open for registration.</p>
      </div>
    `;
    return;
  }
  
  list.innerHTML = seasons.map(season => {
    const registered = registrations.some(registration =>
      String(registration.tournament_id) === String(season.tournament_id) &&
      registration.payment_status === "paid"
    );
    
    const deadline = season.registration_deadline ?
      new Date(Number(season.registration_deadline)).toLocaleDateString(
        "en-NG", { day: "numeric", month: "short", year: "numeric" }
      ) :
      "No deadline";
    
    const prizes = season.prize_distribution || {
      first: 0,
      second: 0,
      third: 0,
      fourth: 0
    };
    
    return `
      <article class="sr-season-card">
        <div class="sr-season-info">
          <p class="sr-competition-name">${escapeHtml(season.competition_name || "")}</p>
          <p>Season: ${escapeHtml(season.season ?? "N/A")}</p>
          <p>${escapeHtml(String(season.available_spaces ?? 0))} spaces remaining</p>
          <p>Registration deadline: ${escapeHtml(deadline)}</p>
        </div>

        <div class="sr-fees">
          <div>
            <span>Registration fee</span>
            <strong>${formatMoney(season.registration_fee)}</strong>
          </div>
          <div>
            <span>Admin fee</span>
            <strong>${formatMoney(season.admin_fee)}</strong>
          </div>
          <div class="sr-total">
            <span>Total</span>
            <strong>${formatMoney(season.total_amount)}</strong>
          </div>
        </div>

        <div class="sr-prize-section">
          <div class="sr-prize-header">
            <span>Expected Prize Pool</span>
            <strong>${formatMoney(season.prize_pool || 0)}</strong>
          </div>

          <div class="sr-prize-distribution">
            <div>
              <span>🥇 1st</span>
              <strong>${formatMoney(prizes.first)}</strong>
            </div>
            <div>
              <span>🥈 2nd</span>
              <strong>${formatMoney(prizes.second)}</strong>
            </div>
            <div>
              <span>🥉 3rd</span>
              <strong>${formatMoney(prizes.third)}</strong>
            </div>
            <div>
              <span>4th</span>
              <strong>${formatMoney(prizes.fourth)}</strong>
            </div>
          </div>

          <small>Based on ${escapeHtml(String(season.paid_registration_count ?? 0))} paid registrations. Prize pool may increase as more players register.</small>
        </div>

        ${registered ? `
          <div class="sr-registered-badge">
            <span>✓</span>
            Already Registered · Payment Confirmed
          </div>
        ` : `
          <button
            type="button"
            class="sr-register-btn"
            data-register-season="${escapeHtml(season.tournament_id)}"
            ${loading ? "disabled" : ""}
          >
            Register & Pay
          </button>
        `}
      </article>
    `;
  }).join("");
}
function renderMySeasonRegistrations(list) {
  if (!registrations.length) {
    list.innerHTML = `
      <div class="sr-empty">
        <h3>No registrations yet</h3>
        <p>Your season registrations will appear here.</p>
        <button type="button" data-view="available">Explore Seasons</button>
      </div>
    `;
    bindSeasonRegistrationEvents();
    return;
  }
  list.innerHTML = registrations.map(registration => {
    const status = String(
      registration.payment_status || "pending"
    ).toLowerCase();
    const rejectionReason =
      registration.rejection_reason ||
      registration.payment_rejection_reason ||
      "";
    const statusLabels = {
      paid: "Paid",
      pending: "Payment Pending",
      submitted: "Submitted",
      rejected: "Rejected"
    };
    return `
      <article class="sr-season-card">
        <div class="sr-season-info">
          <p class="sr-competition-name">
            ${escapeHtml(registration.competition_name || "")}
          </p>
          <p>
            Season: ${escapeHtml(registration.season ?? "N/A")}
          </p>
          <p>
            Reference: ${escapeHtml(registration.payment_reference || "Not available")}
          </p>
        </div>
        <div class="sr-fees">
          <div>
            <span>Registration fee</span>
            <strong>${formatMoney(registration.league_entry_fee)}</strong>
          </div>
          <div>
            <span>Admin fee</span>
            <strong>${formatMoney(registration.admin_fee)}</strong>
          </div>
          <div class="sr-total">
            <span>Total</span>
            <strong>${formatMoney(registration.total_amount)}</strong>
          </div>
        </div>
        <span class="sr-status sr-status-${escapeHtml(status)}">
          ${escapeHtml(statusLabels[status] || status)}
        </span>
        ${
          status === "rejected" && rejectionReason
            ? `
              <div class="sr-rejection-reason">
                <strong>Rejection reason</strong>
                <p>${escapeHtml(rejectionReason)}</p>
              </div>
            `
            : ""
        }
        ${
          status !== "paid"
            ? `
              <button
                type="button"
                class="sr-register-btn"
                data-register-season="${escapeHtml(registration.tournament_id)}"
              >Try Registration Again</button>
            `
            : ""
        }
      </article>
    `;
  }).join("");
  bindSeasonRegistrationEvents();
}

function openSeasonRegistration() {
  const page = document.getElementById("seasonRegistrationApp");
  
  if (!page) {
    console.error("Season Registration page not found.");
    return;
  }
  
  page.hidden = false;
  currentView = "available";
  
  bindSeasonRegistrationEvents();
  renderSeasonRegistration();
  
  loadSeasonRegistrationData();
}

function closeSeasonRegistration() {
  const page = document.getElementById("seasonRegistrationApp");
  
  if (page) {
    page.hidden = true;
  }
  
  if (typeof window.showHomepage === "function") {
    window.showHomepage();
  } else {
    history.back();
  }
}

function clearMessage() {
  const message = document.getElementById("srMessage");
  if (!message) return;
  message.textContent = "";
  message.hidden = true;
  message.className = "sr-message";
}

async function reviewBankTransfer(registrationId, decision) {
  if (!registrationId) {
    showAlert("Payment registration ID is missing.", "error");
    return;
  }
  if (!["approve", "reject"].includes(decision)) {
    showAlert("Invalid review action.", "error");
    return;
  }
  let rejectionReason = "";
  if (decision === "approve") {
    const confirmed = await showConfirmModal(
      "Have you verified this payment and want to approve it?",
      "Approve Payment",
      "Cancel"
    );
    if (!confirmed) return;
  }
  if (decision === "reject") {
    const reasonChoice = await showConfirmModal(
      "Select the reason for rejecting this payment.",
      "Wrong Amount",
      "Payment Not Received"
    );
    rejectionReason = reasonChoice ?
      "Wrong amount paid." :
      "Payment not received.";
    const confirmed = await showConfirmModal(
      `Confirm rejection?\n\nReason: ${rejectionReason}`,
      "Reject Payment",
      "Cancel"
    );
    if (!confirmed) return;
  }
  const list = document.getElementById("srAdminReviewsList");
  const buttons = list ?
    Array.from(
      list.querySelectorAll("[data-registration-id]")
    ).filter(
      button =>
      String(button.dataset.registrationId) ===
      String(registrationId)
    ) : [];
  buttons.forEach(button => {
    button.disabled = true;
  });
  try {
    const token = getToken();
    if (!token) {
      throw new Error("Please log in to continue.");
    }
    const response = await apiRequest(
      `${API}/season-registrations/bank-transfer/review`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token
        },
        body: JSON.stringify({
          registration_id: registrationId,
          decision,
          ...(decision === "reject" ? { rejection_reason: rejectionReason } : {})
        })
      },
      () => reviewBankTransfer(registrationId, decision)
    );
    if (!response) {
      buttons.forEach(button => {
        button.disabled = false;
      });
      return;
    }
    const responseText = await response.text();
    let result;
    try {
      result = JSON.parse(responseText);
    } catch {
      throw new Error(
        `Invalid server response (${response.status}).`
      );
    }
    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Unable to review this payment."
      );
    }
    showAlert(
      result.message ||
      (decision === "approve" ?
        "Payment approved successfully." :
        "Payment rejected successfully."),
    );
    await loadPendingBankTransfers();
    await loadSeasonRegistrationData();
  } catch (error) {
    console.error("Bank transfer review error:", error);
    showAlert(
      error.message || "Unable to review this payment.",
      "error"
    );
    buttons.forEach(button => {
      button.disabled = false;
    });
  }
}

function formatPaymentMoney(amount) {
  return "₦" + (Number(amount) || 0).toLocaleString("en-NG");
}

function formatPaymentDate(timestamp) {
  if (!timestamp) return "Date unavailable";
  const date = new Date(Number(timestamp));
  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }
  return date.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function getPaymentStatusClass(status) {
  const allowed = [
    "paid",
    "pending",
    "submitted",
    "rejected",
    "refunded"
  ];
  return allowed.includes(String(status).toLowerCase()) ?
    String(status).toLowerCase() :
    "unknown";
}

function renderPaymentStat(label, value) {
  return `
    <div class="payment-history-stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(String(value))}</strong>
    </div>
  `;
}

function renderPaymentHistoryItem(registration) {
  const status = String(
    registration.payment_status || "unknown"
  ).toLowerCase();
  const username = registration.username || "Player";
  const amount = formatPaymentMoney(registration.total_amount);
  const date = formatPaymentDate(registration.created_at);
  return `
    <div class="payment-history-item">
      <div>
        <div class="payment-history-player">
          ${escapeHtml(username)}
        </div>
        <div class="payment-history-date">
          ${escapeHtml(date)}
        </div>
        <span class="payment-history-status ${getPaymentStatusClass(status)}">
          ${escapeHtml(status)}
        </span>
      </div>
      <div class="payment-history-amount">
        ${escapeHtml(amount)}
      </div>
    </div>
  `;
}

function renderTournamentPaymentHistory(tournament) {
  const registrations = tournament.registrations || [];
  const summary = tournament.summary || {};
  return `
    <div class="payment-history-group">
      <div class="payment-history-group-header">
        <h3>${escapeHtml(tournament.tournament_name || "Tournament")}</h3>
        <p>Season: ${escapeHtml(String(tournament.season ?? "N/A"))}</p>
      </div>
      <div class="payment-history-group-summary">
        <div>
          Registrations
          <strong>${Number(summary.total_registrations) || 0}</strong>
        </div>
        <div>
          Payments received
          <strong>${formatPaymentMoney(summary.total_amount_paid)}</strong>
        </div>
        <div>
          Pending amount
          <strong>${formatPaymentMoney(summary.pending_amount)}</strong>
        </div>
      </div>
      <div class="payment-history-list">
        ${
          registrations.length
            ? registrations.map(renderPaymentHistoryItem).join("")
            : `<div class="payment-history-empty">No registrations found.</div>`
        }
      </div>
    </div>
  `;
}

function renderSingleTournamentPaymentHistory(data) {
  const tournament = data.tournament || {};
  const registrations = data.registrations || [];
  const summary = data.summary || {};
  document.getElementById("paymentHistorySummary").innerHTML = `
    ${renderPaymentStat(
      "Registrations",
      Number(summary.total_registrations) || 0
    )}
    ${renderPaymentStat(
      "Payments received",
      formatPaymentMoney(summary.total_amount_paid)
    )}
    ${renderPaymentStat(
      "Pending amount",
      formatPaymentMoney(summary.pending_amount)
    )}
    ${renderPaymentStat(
      "Refunded amount",
      formatPaymentMoney(summary.total_amount_refunded)
    )}
  `;
  document.getElementById("paymentHistoryContent").innerHTML = `
    <div class="payment-history-group">
      <div class="payment-history-group-header">
        <h3>${escapeHtml(tournament.name || "Tournament")}</h3>
        <p>Season: ${escapeHtml(String(tournament.season ?? "N/A"))}</p>
      </div>
      <div class="payment-history-list">
        ${
          registrations.length
            ? registrations.map(renderPaymentHistoryItem).join("")
            : `<div class="payment-history-empty">No payment registrations found for this tournament.</div>`
        }
      </div>
    </div>
  `;
}

function renderAdminPaymentHistory(tournaments) {
  const totals = tournaments.reduce((acc, tournament) => {
    const summary = tournament.summary || {};
    acc.registrations += Number(summary.total_registrations) || 0;
    acc.paid += Number(summary.total_amount_paid) || 0;
    acc.pending += Number(summary.pending_amount) || 0;
    acc.refunded += Number(summary.total_amount_refunded) || 0;
    return acc;
  }, {
    registrations: 0,
    paid: 0,
    pending: 0,
    refunded: 0
  });
  document.getElementById("paymentHistorySummary").innerHTML = `
    ${renderPaymentStat("Tournaments", tournaments.length)}
    ${renderPaymentStat("Registrations", totals.registrations)}
    ${renderPaymentStat("Payments received", formatPaymentMoney(totals.paid))}
    ${renderPaymentStat("Pending amount", formatPaymentMoney(totals.pending))}
  `;
  document.getElementById("paymentHistoryContent").innerHTML =
    tournaments.length ?
    tournaments.map(renderTournamentPaymentHistory).join("") :
    `<div class="payment-history-empty">No payment history found for your tournaments.</div>`;
}

async function loadPaymentHistory(tournamentId = null) {
  const summary = document.getElementById("paymentHistorySummary");
  const content = document.getElementById("paymentHistoryContent");
  
  if (!summary || !content) return;
  
  const user = getCurrentUser();
  
  if (!user) {
    summary.innerHTML = "";
    content.innerHTML = `
      <div class="payment-history-empty">
        Please log in to view payment history.
      </div>
    `;
    return;
  }
  
  if (user.role === "player" && !tournamentId) {
    summary.innerHTML = "";
    content.innerHTML = `
      <div class="payment-history-empty">
        Please open a tournament first to view payment history.
      </div>
    `;
    return;
  }
  
  if (user.role !== "admin" && user.role !== "player") {
    summary.innerHTML = "";
    content.innerHTML = `
      <div class="payment-history-empty">
        You do not have permission to view payment history.
      </div>
    `;
    return;
  }
  
  const query = tournamentId ?
    `?tournament_id=${encodeURIComponent(tournamentId)}` :
    "";
  
  summary.innerHTML = "";
  content.innerHTML = `
    <div class="payment-history-empty">
      Loading payment history...
    </div>
  `;
  
  showLoader();
  
  try {
    const response = await apiRequest(
      `${API}/season-registrations/history${query}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${getToken()}`
        }
      },
      () => loadPaymentHistory(tournamentId)
    );
    
    if (!response) return;
    
    const result = await response.json();
    
    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Failed to load payment history."
      );
    }
    
    if (tournamentId) {
      renderSingleTournamentPaymentHistory(result.data || {});
    } else {
      renderAdminPaymentHistory(
        Array.isArray(result.data) ? result.data : []
      );
    }
  } catch (error) {
    summary.innerHTML = "";
    content.innerHTML = `
      <div class="payment-history-empty">
        ${escapeHtml(
          error.message || "Unable to load payment history."
        )}
        <br><br>
        <button type="button" id="retryPaymentBtn" class="retry-btn">
          Try Again
        </button>
      </div>
    `;
    
    const retryBtn = document.getElementById("retryPaymentBtn");
    
    if (retryBtn) {
      retryBtn.addEventListener("click", () => loadPaymentHistory(tournamentId));
    }
  } finally {
    hideLoader();
  }
}


async function openPaymentHistoryPage() {
  const user = getCurrentUser();
  
  if (!user) {
    showAlert("Please log in to view payment history.");
    return;
  }
  
  const section = document.getElementById("paymentHistorySection");
  
  if (!section) {
    showAlert("Payment history page was not found.");
    return;
  }
  
  section.hidden = false;
  
  if (user.role === "admin") {
    await loadPaymentHistory();
    return;
  }
  
  if (user.role === "player") {
    if (!currentTournament?.id) {
      showAlert("Please open a tournament first.");
      return;
    }
    document.getElementById("nav").style.display = "none";
    
    await loadPaymentHistory(currentTournament.id);
    return;
  }
  
  showAlert("You do not have permission to view payment history.");
}

function closePaymentHistoryPage() {
  document.getElementById("nav").style.display = "flex";
  const section = document.getElementById("paymentHistorySection");
  if (section) {
    section.hidden = true;
  }
}


function switchFinancialTab(tab) {
  const user = getCurrentUser();
  
  if (!user) {
    showAlert("Please log in to continue.");
    return;
  }
  
  const allowedTabs = [
    "history",
    "prizes",
    "expenses",
    "summary",
    "contributions"
  ];
  
  if (!allowedTabs.includes(tab)) {
    return;
  }
  
  if (user.role !== "admin" && tab !== "history") {
    showAlert("You do not have permission to access this section.");
    return;
  }
  
  document.querySelectorAll(".financial-tab-content").forEach(section => {
    section.hidden = true;
  });
  
  document.querySelectorAll(".financial-nav-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.financialTab === tab
    );
  });
  
  const sections = {
    history: "financialHistoryTab",
    prizes: "financialPrizesTab",
    expenses: "financialExpensesTab",
    summary: "financialSummaryTab",
    contributions: "financialContributionsTab"
  };
  
  const section = document.getElementById(sections[tab]);
  
  if (!section) {
    showAlert("Financial section was not found.");
    return;
  }
  
  section.hidden = false;
  
  if (tab === "history") {
    const tournamentId = currentTournament?.id || null;
    loadPaymentHistory(tournamentId);
    return;
  }
  
  if (tab === "prizes") {
    loadFinancialPrizes();
    return;
  }
  
  if (tab === "expenses") {
    loadFinancialExpenses();
    return;
  }
  
  if (tab === "summary") {
    loadFinancialSummary();
    return;
  }
  
  if (tab === "contributions") {
    loadFinancialContributions();
  }
}


async function refreshFinancialPage() {
  const activeButton = document.querySelector(
    ".financial-nav-btn.active"
  );
  const tab = activeButton?.dataset.financialTab || "history";
  switchFinancialTab(tab);
}
async function openPaymentHistoryPage() {
  const user = getCurrentUser();
  if (!user) {
    showAlert("Please log in to view financial management.");
    return;
  }
  const section = document.getElementById("paymentHistorySection");
  if (!section) {
    showAlert("Financial management page was not found.");
    return;
  }
  section.hidden = false;
  updateFinancialActionButtons();
  const adminTabs = document.querySelectorAll(
    '[data-financial-tab="prizes"], [data-financial-tab="expenses"], [data-financial-tab="summary"], [data-financial-tab="contributions"]'
  );
  adminTabs.forEach(button => {
    button.hidden = user.role !== "admin";
  });
  if (user.role === "admin") {
    switchFinancialTab("summary");
    return;
  }
  if (user.role === "player") {
    document.getElementById("nav").style.display = "none";
    switchFinancialTab("history");
    return;
  }
  showAlert("You do not have permission to access this page.");
}

function closePaymentHistoryPage() {
  const section = document.getElementById("paymentHistorySection");
  if (section) {
    section.hidden = true;
  }
  const nav = document.getElementById("nav");
  if (nav) {
    nav.style.display = "flex";
  }
}

function renderFinancialSummary(data) {
  const container = document.getElementById("financialOverviewContent");
  if (!container) return;
  const summary = data.summary || {};
  const registrations = summary.registrations || {};
  const contributions = summary.contributions || {};
  const prizes = summary.prizes || {};
  const expenses = summary.expenses || {};
  const amountReceived = Number(registrations.amount_received) || 0;
  const amountRefunded = Number(registrations.amount_refunded) || 0;
  const sponsorshipAmount = Number(contributions.sponsorship_amount) || 0;
  const adminContributionAmount = Number(contributions.admin_contribution_amount) || 0;
  const additionalIncome = Number(contributions.total_amount) ||
    sponsorshipAmount + adminContributionAmount;
  const prizesPaid = Number(prizes.amount_paid) || 0;
  const expensesPaid = Number(expenses.amount_paid) || 0;
  const netBalance = Number(summary.net_balance) || 0;
  const totalFundsReceived = Number(summary.total_funds_received) ||
    amountReceived + additionalIncome;
  container.innerHTML = `
    <div class="financial-overview-grid">
      <div class="financial-overview-card">
        <span>Registration Revenue</span>
        <strong>${escapeHtml(formatPaymentMoney(amountReceived))}</strong>
        <small>${Number(registrations.paid) || 0} paid registrations</small>
      </div>
      <div class="financial-overview-card">
        <span>Sponsorship Income</span>
        <strong>${escapeHtml(formatPaymentMoney(sponsorshipAmount))}</strong>
        <small>${Number(contributions.sponsorship_count) || 0} sponsorship records</small>
      </div>
      <div class="financial-overview-card">
        <span>Admin Contributions</span>
        <strong>${escapeHtml(formatPaymentMoney(adminContributionAmount))}</strong>
        <small>${Number(contributions.admin_contribution_count) || 0} contribution records</small>
      </div>
      <div class="financial-overview-card">
        <span>Total Funds Received</span>
        <strong>${escapeHtml(formatPaymentMoney(totalFundsReceived))}</strong>
        <small>Registration revenue and additional income</small>
      </div>
      <div class="financial-overview-card">
        <span>Prize Money Paid</span>
        <strong>${escapeHtml(formatPaymentMoney(prizesPaid))}</strong>
        <small>${Number(prizes.paid) || 0} paid prizes</small>
      </div>
      <div class="financial-overview-card">
        <span>Expenses Paid</span>
        <strong>${escapeHtml(formatPaymentMoney(expensesPaid))}</strong>
        <small>${Number(expenses.paid) || 0} paid expenses</small>
      </div>
      <div class="financial-overview-card">
        <span>Net Balance</span>
        <strong class="${netBalance < 0 ? "negative" : "positive"}">
          ${escapeHtml(formatPaymentMoney(netBalance))}
        </strong>
        <small>After recorded payouts and expenses</small>
      </div>
    </div>
    <div class="financial-breakdown">
      <h3>Registration Payments</h3>
      <div class="financial-breakdown-row">
        <span>Total registrations</span>
        <strong>${Number(registrations.total) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Pending registrations</span>
        <strong>${Number(registrations.pending) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Pending amount</span>
        <strong>${escapeHtml(formatPaymentMoney(registrations.pending_amount))}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Refunded registrations</span>
        <strong>${Number(registrations.refunded) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Amount refunded</span>
        <strong>${escapeHtml(formatPaymentMoney(amountRefunded))}</strong>
      </div>
    </div>
    <div class="financial-breakdown">
      <h3>Sponsorships & Admin Contributions</h3>
      <div class="financial-breakdown-row">
        <span>Total contribution records</span>
        <strong>${Number(contributions.total) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Sponsorship records</span>
        <strong>${Number(contributions.sponsorship_count) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Sponsorship income</span>
        <strong>${escapeHtml(formatPaymentMoney(sponsorshipAmount))}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Admin contribution records</span>
        <strong>${Number(contributions.admin_contribution_count) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Admin contributions</span>
        <strong>${escapeHtml(formatPaymentMoney(adminContributionAmount))}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Total additional income</span>
        <strong>${escapeHtml(formatPaymentMoney(additionalIncome))}</strong>
      </div>
    </div>
    <div class="financial-breakdown">
      <h3>Prize Payouts</h3>
      <div class="financial-breakdown-row">
        <span>Total prize records</span>
        <strong>${Number(prizes.total) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Pending approval</span>
        <strong>${Number(prizes.pending) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Approved, awaiting payment</span>
        <strong>${Number(prizes.approved) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Approved amount</span>
        <strong>${escapeHtml(formatPaymentMoney(prizes.approved_amount))}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Pending prize amount</span>
        <strong>${escapeHtml(formatPaymentMoney(prizes.pending_amount))}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Cancelled prizes</span>
        <strong>${Number(prizes.cancelled) || 0}</strong>
      </div>
    </div>
    <div class="financial-breakdown">
      <h3>Expenses</h3>
      <div class="financial-breakdown-row">
        <span>Total expense records</span>
        <strong>${Number(expenses.total) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Pending approval</span>
        <strong>${Number(expenses.pending) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Approved, awaiting payment</span>
        <strong>${Number(expenses.approved) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Approved amount</span>
        <strong>${escapeHtml(formatPaymentMoney(expenses.approved_amount))}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Pending expense amount</span>
        <strong>${escapeHtml(formatPaymentMoney(expenses.pending_amount))}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Rejected expenses</span>
        <strong>${Number(expenses.rejected) || 0}</strong>
      </div>
      <div class="financial-breakdown-row">
        <span>Cancelled expenses</span>
        <strong>${Number(expenses.cancelled) || 0}</strong>
      </div>
    </div>
  `;
}
async function loadFinancialSummary() {
  const container = document.getElementById("financialOverviewContent");
  if (!container) return;
  
  const tournamentId = currentTournament?.id || null;
  
  const query = tournamentId ?
    `?tournament_id=${encodeURIComponent(tournamentId)}` :
    "";
  
  container.innerHTML = `
    <div class="payment-history-empty">
      Loading financial summary...
    </div>
  `;
  
  showLoader();
  
  try {
    const res = await apiRequest(
      `${API}/financial/summary${query}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${getToken()}`
        }
      },
      () => loadFinancialSummary()
    );
    
    if (!res) return;
    
    const result = await res.json();
    
    if (!res.ok || !result.success) {
      throw new Error(
        result.message || "Failed to load financial summary."
      );
    }
    
    renderFinancialSummary(result);
  } catch (error) {
    container.innerHTML = `
      <div class="payment-history-empty">
        ${escapeHtml(error.message || "Unable to load financial summary.")}
      </div>
    `;
  } finally {
    hideLoader();
  }
}

function renderFinancialPrizes(data) {
  const summary = document.getElementById("financialPrizeSummary");
  const content = document.getElementById("financialPrizeContent");
  if (!summary || !content) return;
  const prizes = Array.isArray(data) ? data : [];
  const totals = prizes.reduce((result, prize) => {
    const amount = Number(prize.amount) || 0;
    const status = String(prize.status || "").toLowerCase();
    result.total += amount;
    result.count++;
    if (status === "pending") {
      result.pending += amount;
      result.pendingCount++;
    } else if (status === "approved") {
      result.approved += amount;
      result.approvedCount++;
    } else if (status === "paid") {
      result.paid += amount;
      result.paidCount++;
    }
    return result;
  }, {
    total: 0,
    count: 0,
    pending: 0,
    pendingCount: 0,
    approved: 0,
    approvedCount: 0,
    paid: 0,
    paidCount: 0
  });
  summary.innerHTML = `
    <div class="payment-history-stat">
      <div class="payment-history-stat-label">Total Prize Records</div>
      <div class="payment-history-stat-value">${totals.count}</div>
    </div>
    <div class="payment-history-stat">
      <div class="payment-history-stat-label">Pending Payouts</div>
      <div class="payment-history-stat-value">${formatPaymentMoney(totals.pending)}</div>
      <div class="payment-history-stat-description">${totals.pendingCount} records</div>
    </div>
    <div class="payment-history-stat">
      <div class="payment-history-stat-label">Awaiting Payment</div>
      <div class="payment-history-stat-value">${formatPaymentMoney(totals.approved)}</div>
      <div class="payment-history-stat-description">${totals.approvedCount} records approved</div>
    </div>
    <div class="payment-history-stat">
      <div class="payment-history-stat-label">Total Paid</div>
      <div class="payment-history-stat-value">${formatPaymentMoney(totals.paid)}</div>
      <div class="payment-history-stat-description">${totals.paidCount} completed payouts</div>
    </div>
  `;
  if (!prizes.length) {
    content.innerHTML = `
      <div class="payment-history-empty">
        No prize payout records found.
      </div>
    `;
    return;
  }
  content.innerHTML = `
    <div class="payment-history-list">
      ${prizes.map(prize => {
        const status = String(prize.status || "unknown").toLowerCase();
        const allowedStatuses = ["pending", "approved", "paid", "cancelled"];
        const statusClass = allowedStatuses.includes(status) ? status : "unknown";
        const username = escapeHtml(prize.username || "Unknown player");
        const tournament = escapeHtml(prize.tournament_name || "Tournament");
        const prizeName = escapeHtml(prize.prize_name || "Prize");
        const position = escapeHtml(prize.position || "");
        const amount = formatPaymentMoney(prize.amount);
        const dateValue = prize.awarded_at || prize.created_at;
        const date = dateValue
          ? formatFinancialDate(dateValue)
          : "Date unavailable";
        const bankName = String(prize.payout_bank_name || "").trim();
        const accountName = String(prize.payout_account_name || "").trim();
        const accountNumber = String(prize.payout_account_number || "").trim();
        const hasBankDetails = Boolean(
          bankName || accountName || accountNumber
        );
        const bankDetails = hasBankDetails ? `
          <div class="financial-prize-bank-details">
            <div class="financial-prize-bank-heading">Player Payout Details</div>
            ${bankName ? `
              <div class="financial-prize-bank-row">
                <span>Bank</span>
                <strong>${escapeHtml(bankName)}</strong>
              </div>
            ` : ""}
            ${accountName ? `
              <div class="financial-prize-bank-row">
                <span>Account Name</span>
                <strong>${escapeHtml(accountName)}</strong>
              </div>
            ` : ""}
            ${accountNumber ? `
              <div class="financial-prize-bank-row">
                <span>Account Number</span>
                <div class="financial-prize-account-copy">
                  <button
                    type="button"
                    class="financial-prize-copy-btn"
                    data-account-number="${escapeHtml(accountNumber)}"
                    aria-label="Copy account number"
                    title="Copy account number"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <rect x="8" y="8" width="12" height="12" rx="2"></rect>
                      <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"></path>
                    </svg>
                  </button>
                  <strong>${escapeHtml(accountNumber)}</strong>
                </div>
              </div>
            ` : ""}
          </div>
        ` : "";
        let actions = "";
        if (status === "pending") {
          actions = `
            <button type="button" class="financial-approve-btn" onclick="approveFinancialPrize('${escapeHtml(prize.id)}')">
              Approve
            </button>
          `;
        } else if (status === "approved") {
          actions = ` <
    button type = "button"
  class = "financial-pay-btn"
  onclick = "payFinancialPrize('${escapeHtml(prize.id)}')" >
    Mark as Paid <
    /button>
  `;
        }
        return ` <
  article class = "payment-history-item" >
  <div class="payment-history-item-main">
              <h4 class="payment-history-item-title">${prizeName}</h4>
              <div class="payment-history-item-details">
                <span>Player: ${username}</span>
                <span>Tournament: ${tournament}</span>
                ${position ? `<span>Position: ${position}</span>` : ""}
                <span>Date: ${escapeHtml(date)}</span>
              </div>
              ${bankDetails}
              ${actions ? `<div class="financial-action-buttons">${actions}</div>` : ""}
            </div> <
  div class = "payment-history-item-side" >
  <div class="payment-history-item-amount">${amount}</div> <
  span class = "payment-history-status ${statusClass}" > $ { escapeHtml(status) }
  </span> <
  /div> < /
  article >
    `;
      }).join("")}
    </div>
  `;
}
document.addEventListener("click", async event => {
  const button = event.target.closest(".financial-prize-copy-btn");
  if (!button) return;
  const accountNumber = button.dataset.accountNumber;
  if (!accountNumber) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(accountNumber);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = accountNumber;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      textarea.remove();
      if (!copied) throw new Error("Copy failed");
    }
    button.classList.add("copied");
    button.title = "Copied!";
    button.setAttribute("aria-label", "Account number copied");
    setTimeout(() => {
      button.classList.remove("copied");
      button.title = "Copy account number";
      button.setAttribute("aria-label", "Copy account number");
    }, 1500);
  } catch (error) {
    console.error("Failed to copy account number:", error);
    showAlert("Unable to copy account number. Please copy it manually.");
  }
});
async function loadFinancialPrizes() {
  const content = document.getElementById("financialPrizeContent");
  if (!content) return;
  
  const user = getCurrentUser();
  
  if (!user) {
    content.innerHTML = `
      <div class="payment-history-empty">
        Please log in to view prize payouts.
      </div>
    `;
    return;
  }
  
  let url = `${API}/financial/prizes`;
  const tournamentId = currentTournament?.id;
  
  if (user.role === "player") {
    if (!tournamentId) {
      content.innerHTML = `
        <div class="payment-history-empty">
          Please open a tournament first to view prize payouts.
        </div>
      `;
      return;
    }
    
    url += `?tournament_id=${encodeURIComponent(tournamentId)}`;
  } else if (user.role === "admin") {
    if (tournamentId) {
      url += `?tournament_id=${encodeURIComponent(tournamentId)}`;
    }
  } else {
    content.innerHTML = `
      <div class="payment-history-empty">
        You do not have permission to view prize payouts.
      </div>
    `;
    return;
  }
  
  content.innerHTML = `
    <div class="payment-history-empty">
      Loading prize payouts...
    </div>
  `;
  
  showLoader();
  
  try {
    const response = await apiRequest(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${getToken()}`
      }
    });
    
    if (!response) return;
    
    const result = await response.json();
    
    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Unable to load prize payouts."
      );
    }
    
    renderFinancialPrizes(result.data);
    
  } catch (error) {
    content.innerHTML = `
      <div class="payment-history-empty">
        ${escapeHtml(error.message || "Unable to load prize payouts.")}
        <br><br>
        <button type="button" onclick="loadFinancialPrizes()">
          Try Again
        </button>
      </div>
    `;
  } finally {
    hideLoader();
  }
}

function formatFinancialDate(timestamp) {
  if (!timestamp) return "Date unavailable";
  
  let dateValue = Number(timestamp);
  
  if (!Number.isFinite(dateValue)) {
    dateValue = Date.parse(timestamp);
  } else if (dateValue < 1e12) {
    dateValue *= 1000;
  }
  
  const date = new Date(dateValue);
  
  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }
  
  return date.toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
}

async function approveFinancialPrize(id) {
  if (!id) return;
  const confirmed = await showConfirmModal(
    "Are you sure you want to approve this prize payout?",
    "Approve Prize",
    "Cancel"
  );
  if (!confirmed) return;
  showLoader();
  try {
    const response = await apiRequest(
      `${API}/financial/prizes/${encodeURIComponent(id)}/approve`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${getToken()}`
        }
      }
    );
    if (!response) {
      throw new Error("No response received. Please try again.");
    }
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Failed to approve prize payout."
      );
    }
    showAlert("Prize payout approved successfully.");
    await loadFinancialPrizes();
  } catch (error) {
    showAlert(
      error.message || "Unable to approve prize payout."
    );
  } finally {
    hideLoader();
  }
}

async function payFinancialPrize(id) {
  if (!id) return;
  document.getElementById("prizePaymentModal")?.remove();
  const modal = document.createElement("div");
  modal.id = "prizePaymentModal";
  modal.style.cssText = `
    position:fixed;
    inset:0;
    z-index:100000;
    background:rgba(0,0,0,0.65);
    display:flex;
    align-items:center;
    justify-content:center;
    padding:16px;
    box-sizing:border-box;
    overflow-y:auto;
  `;
  modal.innerHTML = `
    <div class="prize-preview-container">
      <h2 style="margin:0 0 6px;">Record Prize Payment</h2>
      <p style="margin:0 0 20px;color:#666;font-size:14px;">
        Enter the payment details. Only record a payment that has actually been made.
      </p>
      <form id="prizePaymentForm">
        <label for="prizePaymentReference">Payment Reference *</label>
        <input
          id="prizePaymentReference"
          name="payout_reference"
          type="text"
          maxlength="200"
          required
          placeholder="Enter transaction reference"
        >
        <label for="prizePaymentMethod">Payment Method *</label>
        <select id="prizePaymentMethod" name="payment_method" required>
          <option value="">Select payment method</option>
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="USSD">USSD</option>
          <option value="Mobile Banking">Mobile Banking</option>
          <option value="Cash">Cash</option>
          <option value="Other">Other</option>
        </select>
        <div
          id="prizePaymentReview"
          style="display:none;background:#eff6ff;border:1px solid #bfdbfe;padding:14px;border-radius:8px;margin:18px 0;overflow-wrap:anywhere;"
        >
          <h3 style="margin:0 0 10px;">Review Payment</h3>
          <div id="prizePaymentReviewContent"></div>
        </div>
        <div
          id="prizePaymentError"
          role="alert"
          style="display:none;color:#b91c1c;margin-bottom:12px;overflow-wrap:anywhere;"
        ></div>
        <div class="prize-preview-actions">
          <button
            type="button"
            id="prizePaymentCancel"
            class="prize-preview-cancel"
          >
            Cancel
          </button>
          <button
            type="button"
            id="prizePaymentReviewButton"
            class="prize-preview-review"
          >
            Review Details
          </button>
          <button
            type="submit"
            id="prizePaymentSubmit"
            class="prize-preview-submit"
          >
            Confirm Payment
          </button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(modal);
  const form = modal.querySelector("#prizePaymentForm");
  const cancelBtn = modal.querySelector("#prizePaymentCancel");
  const reviewBtn = modal.querySelector("#prizePaymentReviewButton");
  const submitBtn = modal.querySelector("#prizePaymentSubmit");
  const errorBox = modal.querySelector("#prizePaymentError");
  const reviewPanel = modal.querySelector("#prizePaymentReview");
  const reviewContent = modal.querySelector("#prizePaymentReviewContent");
  
  function getPaymentData() {
    return {
      payout_reference: form.elements.payout_reference.value.trim(),
      payment_method: form.elements.payment_method.value
    };
  }
  
  function showReview() {
    if (!form.reportValidity()) return false;
    const data = getPaymentData();
    if (!data.payout_reference || !data.payment_method) {
      errorBox.textContent = "Complete all payment details.";
      errorBox.style.display = "block";
      return false;
    }
    reviewContent.innerHTML = `
      <div><strong>Payment Reference:</strong> ${escapeHtml(data.payout_reference)}</div>
      <div><strong>Payment Method:</strong> ${escapeHtml(data.payment_method)}</div>
    `;
    reviewPanel.style.display = "block";
    errorBox.style.display = "none";
    reviewBtn.textContent = "Update Review";
    return true;
  }
  cancelBtn.addEventListener("click", () => {
    modal.remove();
  });
  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.remove();
    }
  });
  reviewBtn.addEventListener("click", showReview);
  form.addEventListener("input", () => {
    reviewPanel.style.display = "none";
    reviewBtn.textContent = "Review Details";
    errorBox.style.display = "none";
  });
  form.addEventListener("change", () => {
    reviewPanel.style.display = "none";
    reviewBtn.textContent = "Review Details";
    errorBox.style.display = "none";
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submitBtn.disabled || !showReview()) return;
    const data = getPaymentData();
    const confirmed = await showConfirmModal(
      "Confirm that this prize payout has actually been paid. This will mark the payout as paid.",
      "Confirm Payment",
      "Cancel"
    );
    if (!confirmed) return;
    submitBtn.disabled = true;
    reviewBtn.disabled = true;
    cancelBtn.disabled = true;
    submitBtn.textContent = "Recording Payment...";
    errorBox.style.display = "none";
    showLoader();
    try {
      const response = await apiRequest(
        `${API}/financial/prizes/${encodeURIComponent(id)}/pay`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${getToken()}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(data)
        }
      );
      if (!response) {
        throw new Error(
          "No response received. Check your connection and try again."
        );
      }
      const responseText = await response.text();
      let result;
      try {
        result = JSON.parse(responseText);
      } catch {
        result = {
          success: false,
          message: responseText || "Server returned an empty response."
        };
      }
      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
          `Failed to record payment. HTTP ${response.status}.`
        );
      }
      modal.remove();
      showAlert(
        result.message || "Prize payout marked as paid successfully."
      );
      await loadFinancialPrizes();
    } catch (error) {
      errorBox.textContent =
        error?.message || "Unable to record prize payment.";
      errorBox.style.display = "block";
      submitBtn.disabled = false;
      reviewBtn.disabled = false;
      cancelBtn.disabled = false;
      submitBtn.textContent = "Confirm Payment";
    } finally {
      hideLoader();
    }
  });
}
async function loadFinancialExpenses() {
  const content = document.getElementById("financialExpenseContent");
  if (!content) return;
  const user = getCurrentUser();
  if (!user || user.role !== "admin") {
    content.innerHTML = `
      <div class="payment-history-empty">
        Only administrators can view expense records.
      </div>
    `;
    return;
  }
  const tournamentId = currentTournament?.id;
  let url = `${API}/financial/expenses`;
  if (tournamentId) {
    url += `?tournament_id=${encodeURIComponent(tournamentId)}`;
  } else {
    url += "?scope=general";
  }
  content.innerHTML = `
    <div class="payment-history-empty">
      Loading expenses...
    </div>
  `;
  showLoader();
  try {
    const response = await apiRequest(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${getToken()}`
      }
    });
    if (!response) return;
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Unable to load expenses."
      );
    }
    renderFinancialExpenses(result.data || []);
  } catch (error) {
    content.innerHTML = `
      <div class="payment-history-empty">
        ${escapeHtml(error.message || "Unable to load expenses.")}
        <br><br>
        <button type="button" onclick="loadFinancialExpenses()">
          Try Again
        </button>
      </div>
    `;
  } finally {
    hideLoader();
  }
}

function renderFinancialExpenses(data) {
  const summary = document.getElementById("financialExpenseSummary");
  const content = document.getElementById("financialExpenseContent");
  
  if (!summary || !content) return;
  
  const expenses = Array.isArray(data) ? data : [];
  
  const totals = {
    total: 0,
    pending: 0,
    approved: 0,
    paid: 0,
    pendingCount: 0,
    approvedCount: 0,
    paidCount: 0
  };
  
  expenses.forEach(expense => {
    const amount = Number(expense.amount) || 0;
    const status = String(expense.status || "").toLowerCase();
    
    totals.total += amount;
    if (status === "pending") {
      totals.pending += amount;
      totals.pendingCount++;
    } else if (status === "approved") {
      totals.approved += amount;
      totals.approvedCount++;
    } else if (status === "paid") {
      totals.paid += amount;
      totals.paidCount++;
    }
  });
  
  summary.innerHTML = `
    <div class="payment-history-stat"> 
      <div class="payment-history-stat-label">Total Expenses</div> 
      <div class="payment-history-stat-value">${expenses.length}</div> 
      <div class="payment-history-stat-description">${escapeHtml(formatPaymentMoney(totals.total))}</div> 
    </div> 
    <div class="payment-history-stat"> 
      <div class="payment-history-stat-label">Pending</div> 
      <div class="payment-history-stat-value">${escapeHtml(formatPaymentMoney(totals.pending))}</div> 
      <div class="payment-history-stat-description">${totals.pendingCount} records</div> 
    </div> 
    <div class="payment-history-stat"> 
      <div class="payment-history-stat-label">Awaiting Payment</div> 
      <div class="payment-history-stat-value">${escapeHtml(formatPaymentMoney(totals.approved))}</div> 
      <div class="payment-history-stat-description">${totals.approvedCount} approved</div> 
    </div> 
    <div class="payment-history-stat"> 
      <div class="payment-history-stat-label">Total Paid</div> 
      <div class="payment-history-stat-value">${escapeHtml(formatPaymentMoney(totals.paid))}</div> 
      <div class="payment-history-stat-description">${totals.paidCount} completed</div> 
    </div>
  `;
  
  if (!expenses.length) {
    content.innerHTML = `<div class="payment-history-empty">No expenses found.</div>`;
    return;
  }
  
  content.innerHTML = `
    <div class="payment-history-list">
      ${expenses.map(expense => {
        const status = String(expense.status || "unknown").toLowerCase();
        const allowed = ["pending", "approved", "paid", "rejected", "cancelled"];
        const statusClass = allowed.includes(status) ? status : "unknown";
        const name = escapeHtml(expense.expense_name || expense.description || "Expense");
        const recipient = escapeHtml(expense.recipient || "Not specified");
        const tournament = escapeHtml(expense.tournament_name || "General expense");
        const amount = escapeHtml(formatPaymentMoney(expense.amount));
        const dateValue = expense.expense_date || expense.created_at;
        const date = dateValue ? formatFinancialDate(dateValue) : "Date unavailable";

        let actions = "";
        if (status === "pending") {
          actions = `<button type="button" class="financial-approve-btn" onclick="approveFinancialExpense('${escapeHtml(expense.id)}')">Approve</button>`;
        } else if (status === "approved") {
          actions = ` < button type = "button"
  class = "financial-pay-btn"
  onclick = "payFinancialExpense('${escapeHtml(expense.id)}')" > Mark as Paid < /button>`;
}
return `
          <article class="payment-history-item">
            <div class="payment-history-item-main">
              <h4 class="payment-history-item-title">${name}</h4>
              <div class="payment-history-item-details">
                <span>Recipient: ${recipient}</span>
                <span>Tournament: ${tournament}</span>
                <span>Date: ${escapeHtml(date)}</span>
              </div>
              ${actions ? `<div class="financial-action-buttons">${actions}</div>` : ""}
            </div>
            <div class="payment-history-item-side">
              <div class="payment-history-item-amount">${amount}</div>
              <span class="payment-history-status ${statusClass}">${escapeHtml(status)}</span>
            </div>
          </article>
        `;
}).join("")
}
</div>
`;
}


function updateFinancialActionButtons() {
  const user = getCurrentUser();
  const isAdmin = user?.role === "admin";
  const hasTournament = Boolean(currentTournament?.id);
  
  const prizeBtn = document.getElementById("createPrizeBtn");
  const tournamentExpenseBtn = document.getElementById("createTournamentExpenseBtn");
  const generalExpenseBtn = document.getElementById("createGeneralExpenseBtn");
  const contributionBtn = document.getElementById("createFinancialContributionBtn");
  
  if (prizeBtn) {
    prizeBtn.hidden = !(isAdmin && hasTournament);
  }
  
  if (tournamentExpenseBtn) {
    tournamentExpenseBtn.hidden = !(isAdmin && hasTournament);
  }
  
  if (generalExpenseBtn) {
    generalExpenseBtn.hidden = !isAdmin;
  }
  
  if (contributionBtn) {
    contributionBtn.hidden = !isAdmin;
  }
}




async function openCreatePrizeForm() {
  const user = getCurrentUser();
  const tournamentId = currentTournament?.id;

  if (user?.role !== "admin") {
    showAlert("Only admins can create prize payouts.");
    return;
  }

  if (!tournamentId) {
    showAlert("Open a tournament before creating a prize payout.");
    return;
  }

  const players = (currentTournament?.tournament_players || [])
    .filter(player => player.status === "accepted" && player.user_id)
    .sort((a, b) =>
      String(a.team_name || "").localeCompare(String(b.team_name || ""))
    );

  if (!players.length) {
    showAlert("There are no accepted players in this tournament.");
    return;
  }

  document.getElementById("prizePreviewModal")?.remove();

  const tournamentName =
    currentTournament?.name ||
    currentTournament?.title ||
    "Current tournament";

  const modal = document.createElement("div");
  modal.id = "prizePreviewModal";

  modal.style.cssText = `
    position: fixed;
    inset: 0;
    z-index: 100000;
    background: rgba(0, 0, 0, 0.65);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    box-sizing: border-box;
    overflow-x: hidden;
    overflow-y: auto;
  `;

  modal.innerHTML = `
    <div class="prize-preview-container">
      <h2 style="margin:0 0 6px;">Create Prize Payout</h2>

      <p style="margin:0 0 20px;color:#666;font-size:14px;">
        Enter the prize details and review before submitting.
      </p>

      <form id="prizePreviewForm">
        <label for="prizePreviewUserId">Prize Recipient *</label>

        <select id="prizePreviewUserId" name="user_id" required>
          <option value="">Select a tournament player</option>
          ${players.map(player => `
            <option value="${escapeHtml(player.user_id)}">
              ${escapeHtml(player.team_name || "Unknown Team")}
            </option>
          `).join("")}
        </select>

        <label for="prizePreviewName">Prize Name *</label>

        <input
          id="prizePreviewName"
          name="prize_name"
          type="text"
          maxlength="200"
          required
          placeholder="e.g. League Champion"
        >

        <label for="prizePreviewPosition">Finishing Position *</label>

        <input
          id="prizePreviewPosition"
          name="position"
          type="number"
          min="1"
          step="1"
          required
          placeholder="e.g. 1"
        >

        <label for="prizePreviewAmount">Prize Amount (₦) *</label>

        <input
          id="prizePreviewAmount"
          name="amount"
          type="number"
          min="1"
          step="1"
          required
          placeholder="Enter prize amount"
        >

        <div class="prize-preview-type">
          <strong>Tournament:</strong>
          <div>${escapeHtml(tournamentName)}</div>
        </div>

        <div
          id="prizePreviewReview"
          style="display:none;background:#eff6ff;border:1px solid #bfdbfe;padding:14px;border-radius:8px;margin-bottom:18px;overflow-wrap:anywhere;"
        >
          <h3>Review Prize Payout</h3>
          <div id="prizePreviewReviewContent"></div>
        </div>

        <div
          id="prizePreviewError"
          role="alert"
          style="display:none;color:#b91c1c;margin-bottom:12px;overflow-wrap:anywhere;"
        ></div>

        <div class="prize-preview-actions">
          <button
            type="button"
            id="prizePreviewCancel"
            class="prize-preview-cancel"
          >
            Cancel
          </button>

          <button
            type="button"
            id="prizePreviewReviewButton"
            class="prize-preview-review"
          >
            Review Details
          </button>

          <button
            type="submit"
            id="prizePreviewSubmit"
            class="prize-preview-submit"
          >
            Confirm &amp; Submit
          </button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(modal);

  const form = modal.querySelector("#prizePreviewForm");
  const cancelBtn = modal.querySelector("#prizePreviewCancel");
  const reviewBtn = modal.querySelector("#prizePreviewReviewButton");
  const submitBtn = modal.querySelector("#prizePreviewSubmit");
  const errorBox = modal.querySelector("#prizePreviewError");
  const reviewPanel = modal.querySelector("#prizePreviewReview");
  const reviewContent = modal.querySelector("#prizePreviewReviewContent");

  function getFormData() {
    const rawPosition = form.elements.position.value;
    const rawAmount = form.elements.amount.value;

    return {
      user_id: form.elements.user_id.value,
      prize_name: form.elements.prize_name.value.trim(),
      position: rawPosition === "" ? null : Number(rawPosition),
      amount: rawAmount === "" ? NaN : Number(rawAmount)
    };
  }

  function validateForm(data) {
    if (!data.user_id || !data.prize_name) {
      return "Select a recipient and enter a prize name.";
    }

    if (!players.some(player => player.user_id === data.user_id)) {
      return "Selected player was not found in the tournament player list.";
    }

    if (!Number.isSafeInteger(data.position) || data.position < 1) {
      return "Enter a valid positive whole finishing position.";
    }

    if (!Number.isSafeInteger(data.amount) || data.amount <= 0) {
      return "Enter a valid positive whole prize amount in naira.";
    }

    return null;
  }

  function showReview() {
    if (!form.reportValidity()) return false;

    const data = getFormData();
    const validationError = validateForm(data);

    if (validationError) {
      errorBox.textContent = validationError;
      errorBox.style.display = "block";
      return false;
    }

    const selectedPlayer = players.find(
      player => player.user_id === data.user_id
    );

    reviewContent.innerHTML = `
      <div><strong>Recipient:</strong>
        ${escapeHtml(selectedPlayer?.team_name || "Unknown Team")}
      </div>

      <div><strong>User ID:</strong>
        ${escapeHtml(data.user_id)}
      </div>

      <div><strong>Prize Name:</strong>
        ${escapeHtml(data.prize_name)}
      </div>

      <div><strong>Position:</strong>
        ${data.position}
      </div>

      <div><strong>Amount:</strong> ₦
        ${data.amount.toLocaleString("en-NG")}
      </div>

      <div><strong>Tournament:</strong>
        ${escapeHtml(tournamentName)}
      </div>
    `;

    reviewPanel.style.display = "block";
    errorBox.style.display = "none";
    reviewBtn.textContent = "Update Review";

    return true;
  }

  cancelBtn.addEventListener("click", () => {
    modal.remove();
  });

  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.remove();
    }
  });

  reviewBtn.addEventListener("click", showReview);

  form.addEventListener("input", () => {
    reviewPanel.style.display = "none";
    reviewBtn.textContent = "Review Details";
    errorBox.style.display = "none";
  });

  form.addEventListener("change", () => {
    reviewPanel.style.display = "none";
    reviewBtn.textContent = "Review Details";
    errorBox.style.display = "none";
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (submitBtn.disabled || !showReview()) return;

    if (currentTournament?.id !== tournamentId) {
      errorBox.textContent =
        "The current tournament has changed. Close this form and try again.";
      errorBox.style.display = "block";
      return;
    }

    const data = getFormData();

    const selectedPlayer = players.find(
      player => player.user_id === data.user_id
    );

    const confirmed = await showConfirmModal(
      `Create a prize payout of ₦${data.amount.toLocaleString("en-NG")} for ${selectedPlayer?.team_name || "the selected player"}?`,
      "Create Prize",
      "Cancel"
    );

    if (!confirmed) return;

    if (currentTournament?.id !== tournamentId) {
      errorBox.textContent =
        "The current tournament has changed. Close this form and try again.";
      errorBox.style.display = "block";
      return;
    }

    const payload = {
      tournament_id: tournamentId,
      user_id: data.user_id,
      prize_name: data.prize_name,
      position: data.position,
      amount: data.amount
    };

    submitBtn.disabled = true;
    reviewBtn.disabled = true;
    cancelBtn.disabled = true;
    submitBtn.textContent = "Submitting...";
    errorBox.style.display = "none";

    showLoader();

    try {
      const response = await apiRequest(`${API}/financial/prizes`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${getToken()}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response) {
        throw new Error(
          "No response received. Check your network connection and try again."
        );
      }

      const responseText = await response.text();

      let result;

      try {
        result = JSON.parse(responseText);
      } catch {
        result = {
          success: false,
          message: responseText || "Server returned an empty response."
        };
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || `Request failed with HTTP ${response.status}.`
        );
      }

      modal.remove();

      showAlert(result.message || "Prize payout created successfully.");

      await loadFinancialPrizes();

    } catch (error) {
      errorBox.textContent =
        error?.message || "An unknown error occurred.";

      errorBox.style.display = "block";

      submitBtn.disabled = false;
      reviewBtn.disabled = false;
      cancelBtn.disabled = false;
      submitBtn.textContent = "Confirm & Submit";

    } finally {
      hideLoader();
    }
  });
}



async function approveFinancialExpense(id) {
  if (!id) return;
  const confirmed = await showConfirmModal(
    "Are you sure you want to approve this expense?",
    "Approve Expense",
    "Cancel"
  );
  if (!confirmed) return;
  showLoader();
  try {
    const response = await apiRequest(
      `
${ API }
/financial/expenses / ${ encodeURIComponent(id) }
/approve`,
{
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${getToken()}`
  }
}
);
if (!response) {
  throw new Error("No response received. Please try again.");
}
const result = await response.json();
if (!response.ok || !result.success) {
  throw new Error(
    result.message || "Failed to approve expense."
  );
}
showAlert(
  result.message || "Expense approved successfully."
);
await loadFinancialExpenses();
}
catch (error) {
  showAlert(
    error.message || "Unable to approve expense."
  );
} finally {
  hideLoader();
}
}

async function payFinancialExpense(id) {
  if (!id) {
    showAlert("Expense ID is missing.");
    return;
  }
  document.getElementById("expensePaymentModal")?.remove();
  const modal = document.createElement("div");
  modal.id = "expensePaymentModal";
  modal.style.cssText = `
    position:fixed;
    inset:0;
    z-index:100000;
    background:rgba(0,0,0,0.65);
    display:flex;
    align-items:center;
    justify-content:center;
    padding:16px;
    box-sizing:border-box;
    overflow-y:auto;
  `;
  modal.innerHTML = `
    <div style="
      width:100%;
      max-width:460px;
      max-height:90vh;
      overflow-y:auto;
      box-sizing:border-box;
      padding:22px;
      border-radius:14px;
      background:#fff;
      color:#111827;
      box-shadow:0 15px 45px rgba(0,0,0,0.2);
      font-family:inherit;
    ">
      <h2 style="margin:0 0 8px;font-size:22px;">
        Record Expense Payment
      </h2>
      <p style="margin:0 0 20px;color:#666;font-size:14px;">
        Enter the details of the payment already made.
      </p>
      <form id="expensePaymentForm">
        <label for="expensePaymentReference" style="
          display:block;
          margin-bottom:7px;
          font-size:14px;
          font-weight:600;
        ">Payment Reference *</label>
        <input
          id="expensePaymentReference"
          name="payment_reference"
          type="text"
          maxlength="200"
          required
          placeholder="Enter transaction reference"
          style="
            display:block;
            width:100%;
            box-sizing:border-box;
            padding:12px;
            margin-bottom:18px;
            border:1px solid #d1d5db;
            border-radius:8px;
            background:#fff;
            color:#111827;
            font:inherit;
          "
        >
        <label for="expensePaymentMethod" style="
          display:block;
          margin-bottom:7px;
          font-size:14px;
          font-weight:600;
        ">Payment Method *</label>
        <select
          id="expensePaymentMethod"
          name="payment_method"
          required
          style="
            display:block;
            width:100%;
            box-sizing:border-box;
            padding:12px;
            margin-bottom:18px;
            border:1px solid #d1d5db;
            border-radius:8px;
            background:#fff;
            color:#111827;
            font:inherit;
          "
        >
          <option value="">Select payment method</option>
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="USSD">USSD</option>
          <option value="Mobile Banking">Mobile Banking</option>
          <option value="Cash">Cash</option>
          <option value="Other">Other</option>
        </select>
        <div id="expensePaymentReview" style="
          display:none;
          padding:14px;
          margin-bottom:18px;
          border:1px solid #bfdbfe;
          border-radius:9px;
          background:#eff6ff;
          color:#1e3a8a;
          font-size:14px;
          line-height:1.8;
          overflow-wrap:anywhere;
        "></div>
        <div id="expensePaymentError" style="
          display:none;
          margin-bottom:12px;
          color:#b91c1c;
          font-size:14px;
          overflow-wrap:anywhere;
        " role="alert"></div>
        <div style="
          display:flex;
          flex-wrap:nowrap;
          gap:7px;
          margin-top:20px;
        ">
          <button
            type="button"
            id="expensePaymentCancel"
            style="
              flex:1;
              min-width:0;
              padding:10px 4px;
              border:1px solid #e5e7eb;
              border-radius:8px;
              background:#f3f4f6;
              color:#374151;
              font-size:12px;
              font-weight:600;
            "
          >Cancel</button>
          <button
            type="button"
            id="expensePaymentReviewButton"
            style="
              flex:1;
              min-width:0;
              padding:10px 4px;
              border:1px solid #bfdbfe;
              border-radius:8px;
              background:#eff6ff;
              color:#1d4ed8;
              font-size:12px;
              font-weight:600;
            "
          >Review</button>
          <button
            type="submit"
            id="expensePaymentSubmit"
            style="
              flex:1;
              min-width:0;
              padding:10px 4px;
              border:0;
              border-radius:8px;
              background:#2563eb;
              color:#fff;
              font-size:12px;
              font-weight:600;
            "
          >Confirm Payment</button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(modal);
  const form = modal.querySelector("#expensePaymentForm");
  const cancelBtn = modal.querySelector("#expensePaymentCancel");
  const reviewBtn = modal.querySelector("#expensePaymentReviewButton");
  const submitBtn = modal.querySelector("#expensePaymentSubmit");
  const reviewPanel = modal.querySelector("#expensePaymentReview");
  const errorBox = modal.querySelector("#expensePaymentError");
  let reviewedReference = null;
  let reviewedMethod = null;
  let submitting = false;
  
  function getPaymentData() {
    return {
      payment_reference: form.elements.payment_reference.value.trim(),
      payment_method: form.elements.payment_method.value
    };
  }
  
  function resetReview() {
    reviewedReference = null;
    reviewedMethod = null;
    reviewPanel.style.display = "none";
    reviewPanel.replaceChildren();
    errorBox.style.display = "none";
  }
  cancelBtn.addEventListener("click", () => {
    if (!submitting) modal.remove();
  });
  modal.addEventListener("click", event => {
    if (event.target === modal && !submitting) {
      modal.remove();
    }
  });
  form.addEventListener("input", resetReview);
  form.addEventListener("change", resetReview);
  reviewBtn.addEventListener("click", () => {
    if (!form.reportValidity()) return;
    const data = getPaymentData();
    if (!data.payment_reference || !data.payment_method) {
      errorBox.textContent = "Complete all payment details.";
      errorBox.style.display = "block";
      return;
    }
    const reference = document.createElement("div");
    reference.textContent = `Payment Reference: ${data.payment_reference}`;
    const method = document.createElement("div");
    method.textContent = `Payment Method: ${data.payment_method}`;
    const warning = document.createElement("p");
    warning.textContent = "Confirm that this expense has actually been paid before proceeding.";
    reviewPanel.replaceChildren(reference, method, warning);
    reviewPanel.style.display = "block";
    reviewedReference = data.payment_reference;
    reviewedMethod = data.payment_method;
    errorBox.style.display = "none";
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submitting || !form.reportValidity()) return;
    const data = getPaymentData();
    if (
      !data.payment_reference ||
      !data.payment_method ||
      data.payment_reference !== reviewedReference ||
      data.payment_method !== reviewedMethod
    ) {
      errorBox.textContent = "Review your payment details before continuing.";
      errorBox.style.display = "block";
      return;
    }
    const confirmed = await showConfirmModal(
      "Confirm that this expense has actually been paid. This will mark it as paid in your financial records.",
      "Confirm Payment",
      "Cancel"
    );
    if (!confirmed) return;
    submitting = true;
    submitBtn.disabled = true;
    reviewBtn.disabled = true;
    cancelBtn.disabled = true;
    submitBtn.textContent = "Recording...";
    showLoader();
    try {
      const response = await apiRequest(
        `${API}/financial/expenses/${encodeURIComponent(id)}/pay`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${getToken()}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(data)
        }
      );
      if (!response) {
        throw new Error("No response received. Please try again.");
      }
      const responseText = await response.text();
      let result;
      try {
        result = JSON.parse(responseText);
      } catch {
        throw new Error(
          responseText || `Invalid server response (${response.status}).`
        );
      }
      if (!response.ok || !result.success) {
        throw new Error(
          result.message || `Failed to record payment (${response.status}).`
        );
      }
      modal.remove();
      showAlert(
        result.message || "Expense payment recorded successfully."
      );
      await loadFinancialExpenses();
    } catch (error) {
      submitting = false;
      submitBtn.disabled = false;
      reviewBtn.disabled = false;
      cancelBtn.disabled = false;
      submitBtn.textContent = "Confirm Payment";
      errorBox.textContent =
        error.message || "Unable to record expense payment.";
      errorBox.style.display = "block";
    } finally {
      hideLoader();
    }
  });
}


async function loadFinancialContributions() {
  const container = document.getElementById("financialContributionContent");
  const summary = document.getElementById("financialContributionSummary");
  if (!container || !summary) {
    console.error("Financial contribution containers were not found.");
    return;
  }
  container.innerHTML = `
    <div class="payment-history-empty">
      Loading contributions...
    </div>
  `;
  try {
    const tournamentId = currentTournament?.id;
    const query = tournamentId ?
      `?tournament_id=${encodeURIComponent(tournamentId)}` :
      "";
    const response = await apiRequest(
      `${API}/financial/contributions${query}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${getToken()}`
        }
      }
    );
    const responseText = await response.text();
    let result;
    try {
      result = JSON.parse(responseText);
    } catch {
      throw new Error(
        responseText || `Invalid server response (${response.status}).`
      );
    }
    if (!response.ok || !result.success) {
      throw new Error(
        result.message || `Failed to load contributions (${response.status}).`
      );
    }
    const contributions = Array.isArray(result.contributions) ?
      result.contributions : [];
    const sponsorships = contributions.filter(
      item => item.contribution_type === "sponsorship"
    );
    const adminContributions = contributions.filter(
      item => item.contribution_type === "admin_contribution"
    );
    const sponsorshipTotal = sponsorships.reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    );
    const adminTotal = adminContributions.reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    );
    summary.innerHTML = `
      <div class="payment-history-summary-card">
        <span>Total Sponsorships</span>
        <strong>${escapeHtml(formatPaymentMoney(sponsorshipTotal))}</strong>
        <small>${sponsorships.length} record(s)</small>
      </div>
      <div class="payment-history-summary-card">
        <span>Admin Contributions</span>
        <strong>${escapeHtml(formatPaymentMoney(adminTotal))}</strong>
        <small>${adminContributions.length} record(s)</small>
      </div>
      <div class="payment-history-summary-card">
        <span>Total Contributions</span>
        <strong>${escapeHtml(formatPaymentMoney(sponsorshipTotal + adminTotal))}</strong>
        <small>${contributions.length} record(s)</small>
      </div>
    `;
    if (!contributions.length) {
      container.innerHTML = `
        <div class="payment-history-empty">
          No sponsorships or contributions have been recorded yet.
        </div>
      `;
      return;
    }
    container.innerHTML = contributions.map(item => {
      const isSponsorship =
        item.contribution_type === "sponsorship";
      const type = isSponsorship ?
        "Sponsorship" :
        "Admin Contribution";
      return `
        <div class="financial-record-card">
          <div class="financial-record-main">
            <div>
              <h4>${escapeHtml(item.contributor_name || "Unknown contributor")}</h4>
              <span class="financial-record-type">
                ${type}
              </span>
            </div>
            <strong>
              ${escapeHtml(formatPaymentMoney(Number(item.amount || 0)))}
            </strong>
          </div>
          <div class="financial-record-details">
            <span>
              Date: ${escapeHtml(
                item.received_at
                  ? formatFinancialDate(item.received_at)
                  : "Not specified"
              )}
            </span>
            ${item.payment_method ? `
              <span>
                Method: ${escapeHtml(item.payment_method)}
              </span>
            ` : ""}
            ${item.payment_reference ? `
              <span>
                Reference: ${escapeHtml(item.payment_reference)}
              </span>
            ` : ""}
            ${item.notes ? `
              <p>${escapeHtml(item.notes)}</p>
            ` : ""}
          </div>
        </div>
      `;
    }).join("");
  } catch (error) {
    console.error("Load financial contributions error:", error);
    summary.innerHTML = "";
    container.innerHTML = `
      <div class="payment-history-empty">
        ${escapeHtml(error.message || "Unable to load contributions.")}
        <button type="button" onclick="loadFinancialContributions()">
          Try Again
        </button>
      </div>
    `;
  }
}

function openCreateFinancialContributionForm() {
  const user = getCurrentUser();
  
  if (!user || user.role !== "admin") {
    showAlert("Only administrators can record contributions.");
    return;
  }
  
  const modal = document.getElementById("financialContributionModal");
  const form = document.getElementById("financialContributionForm");
  const dateInput = document.getElementById("contributionReceivedAt");
  
  if (!modal || !form) {
    showAlert("Contribution form was not found.");
    return;
  }
  
  form.reset();
  
  if (dateInput) {
    dateInput.value = new Date().toLocaleDateString("en-CA");
  }
  
  modal.hidden = false;
}

function closeFinancialContributionForm() {
  const modal = document.getElementById("financialContributionModal");
  
  if (modal) {
    modal.hidden = true;
  }
}




document.getElementById("financialContributionForm")?.addEventListener(
  "submit",
  async function(event) {
    event.preventDefault();
    
    const user = getCurrentUser();
    
    if (!user || user.role !== "admin") {
      showAlert("Only administrators can record contributions.");
      return;
    }
    
    const submitButton = document.getElementById(
      "submitFinancialContributionBtn"
    );
    
    const amount = Number(
      document.getElementById("contributionAmount").value
    );
    
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      showAlert("Enter a valid positive amount in naira.");
      return;
    }
    
    const payload = {
      contribution_type: document.getElementById("contributionType").value,
      contributor_name: document.getElementById("contributorName").value.trim(),
      amount,
      payment_method: document.getElementById("contributionPaymentMethod").value || null,
      payment_reference: document.getElementById("contributionPaymentReference").value.trim() || null,
      received_at: document.getElementById("contributionReceivedAt").value || null,
      notes: document.getElementById("contributionNotes").value.trim() || null,
      tournament_id: currentTournament?.id || null
    };
    
    if (!payload.contributor_name) {
      showAlert("Enter the sponsor or contributor name.");
      return;
    }
    
    if (!["sponsorship", "admin_contribution"].includes(payload.contribution_type)) {
      showAlert("Select a valid contribution type.");
      return;
    }
    
    submitButton.disabled = true;
    
    try {
      const response = await apiRequest(
        `${API}/financial/contributions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`
          },
          body: JSON.stringify(payload)
        }
      );
      
      if (!response || response.success === false) {
        throw new Error(response?.message || "Failed to save contribution.");
      }
      
      closeFinancialContributionForm();
      showAlert("Contribution recorded successfully.");
      
      await loadFinancialContributions();
      await loadFinancialSummary();
    } catch (error) {
      showAlert(error.message || "Unable to save contribution.");
    } finally {
      submitButton.disabled = false;
    }
  }
);



async function setupFriendlyFixtureGenerator() {
  const container =
    document.getElementById("friendlyFixtureGenerator");
  
  const opponentsSelect =
    document.getElementById("friendlyOpponentsPerTeam");
  
  if (!container || !opponentsSelect) return;
  
  const tournament = currentTournament;
  
  const isFriendly =
    tournament?.format?.toLowerCase() === "friendly";
  
  const isAdmin =
    getCurrentUser()?.role === "admin";
  
  container.style.display =
    isFriendly && isAdmin ? "block" : "none";
  
  if (!isFriendly || !isAdmin) return;
  
  opponentsSelect.innerHTML =
    '<option value="">Select opponents</option>';
  
  const teams = await getTeams(tournament.id);
  
  const teamCount = teams.length;
  
  for (let i = 1; i < teamCount; i++) {
    const option = document.createElement("option");
    
    option.value = i;
    option.textContent = `${i} opponent${i === 1 ? "" : "s"}`;
    
    opponentsSelect.appendChild(option);
  }
}


async function generateFriendlyFixtures() {
  const tournament = currentTournament;
  
  if (!tournament?.id) {
    showAlert("Please select a tournament first.");
    return;
  }
  
  if (
    tournament.format?.toLowerCase() !== "friendly"
  ) {
    showAlert("This is not a friendly tournament.");
    return;
  }
  
  if (getCurrentUser()?.role !== "admin") {
    showAlert("Only admins can generate friendly fixtures.");
    return;
  }
  
  const opponentsPerTeam =
    Number(
      document.getElementById(
        "friendlyOpponentsPerTeam"
      ).value
    );
  
  const rounds =
    Number(
      document.getElementById(
        "friendlyRounds"
      ).value
    );
  
  if (!Number.isInteger(opponentsPerTeam) || opponentsPerTeam < 1) {
    showAlert("Please select the number of opponents per team.");
    return;
  }
  
  const confirmed = await new Promise(resolve => {
    showConfirmModal(
      `Generate friendly fixtures with ${opponentsPerTeam} opponent${opponentsPerTeam === 1 ? "" : "s"} per team?`,
      "Generate",
      "Cancel"
    );
    
    confirmYes = () => {
      closeConfirmModal();
      resolve(true);
    };
    
    confirmNo = () => {
      closeConfirmModal();
      resolve(false);
    };
  });
  
  if (!confirmed) return;
  
  showLoader();
  
  try {
    const res = await apiRequest(
      `${API}/tournaments/${encodeURIComponent(tournament.id)}/friendly-fixtures`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: getToken()
        },
        body: JSON.stringify({
          opponents_per_team: opponentsPerTeam,
          rounds
        })
      },
      () => generateFriendlyFixtures()
    );
    
    if (!res) return;
    
    const result = await res.json();
    
    if (!res.ok || !result.success) {
      throw new Error(
        result.message ||
        "Failed to generate friendly fixtures."
      );
    }
    
    showActionModal(
      `${result.total_matches} friendly matches generated successfully.`,
      "success"
    );
    
    await renderFixtures();
    
  } catch (err) {
    showAlert(
      err.message ||
      "Failed to generate friendly fixtures."
    );
  } finally {
    hideLoader();
  }
}

async function openFriendlyTeamsModal() {
  const tournament = getCurrentTournament();
  
  if (!tournament) {
    showAlert("No tournament selected.");
    return;
  }
  
  const modal = document.getElementById("friendlyTeamsModal");
  const title = document.getElementById(
    "friendlyTeamsTournamentName"
  );
  
  if (!modal || !title) return;
  
  title.textContent = tournament.name || "Friendly Tournament";
  
  modal.classList.add("active");
  
  await renderTeams("friendlyTeamsList");
}

function closeFriendlyTeamsModal() {
  document
    .getElementById("friendlyTeamsModal")
    ?.classList.remove("active");
}


async function openCreateExpenseForm(isTournamentExpense = false) {
  const user = getCurrentUser();
  const tournamentId = currentTournament?.id;
  if (user?.role !== "admin") {
    showAlert("Only admins can create expenses.");
    return;
  }
  if (isTournamentExpense && !tournamentId) {
    showAlert("Open a tournament before creating a tournament expense.");
    updateFinancialActionButtons();
    return;
  }
  const existingModal = document.getElementById("expensePreviewModal");
  if (existingModal) existingModal.remove();
  const expenseType = isTournamentExpense ?
    "Tournament Expense" :
    "General Expense";
  const today = new Date();
  const todayDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");
  const modal = document.createElement("div");
  modal.id = "expensePreviewModal";
  modal.style.cssText = `
    position: fixed;
    inset: 0;
    z-index: 100000;
    background: rgba(0, 0, 0, 0.65);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    box-sizing: border-box;
    overflow-x: hidden;
    overflow-y: auto;
  `;
  modal.innerHTML = `
    <div class="expense-preview-container">
      <h2 style="margin:0 0 6px;">Add ${expenseType}</h2>
      <p style="margin:0 0 20px;color:#666;font-size:14px;overflow-wrap:anywhere;">
        Enter the expense details below. Review everything before submitting.
      </p>
      <form id="expensePreviewForm">
        <label for="expensePreviewDescription">Description *</label>
        <input
          id="expensePreviewDescription"
          name="description"
          type="text"
          maxlength="200"
          required
          placeholder="e.g. Internet subscription"
        >
        <label for="expensePreviewCategory">Category *</label>
        <input
          id="expensePreviewCategory"
          name="category"
          type="text"
          maxlength="100"
          list="expenseCategoryOptions"
          required
          placeholder="e.g. Internet, prizes, venue"
        >
        <datalist id="expenseCategoryOptions">
          <option value="Prizes"></option>
          <option value="Venue"></option>
          <option value="Internet"></option>
          <option value="Marketing"></option>
          <option value="Equipment"></option>
          <option value="Operations"></option>
          <option value="Transportation"></option>
          <option value="Other"></option>
        </datalist>
        <label for="expensePreviewAmount">Amount (₦) *</label>
        <input
          id="expensePreviewAmount"
          name="amount"
          type="number"
          min="1"
          step="1"
          inputmode="numeric"
          required
          placeholder="Enter amount in naira"
        >
        <label for="expensePreviewRecipient">Recipient / Payee</label>
        <input
          id="expensePreviewRecipient"
          name="recipient"
          type="text"
          maxlength="200"
          placeholder="Optional"
        >
        <label for="expensePreviewDate">Expense Date *</label>
        <input
          id="expensePreviewDate"
          name="expense_date"
          type="date"
          required
          value="${todayDate}"
        >
        <label for="expensePreviewNotes">Additional Notes</label>
        <textarea
          id="expensePreviewNotes"
          name="notes"
          rows="3"
          maxlength="2000"
          placeholder="Optional details"
        ></textarea>
        <div class="expense-preview-type">
          <strong>Expense Type:</strong>
          ${expenseType}
          ${
            isTournamentExpense
              ? `<br><strong>Tournament:</strong> ${escapeHtml(
                  currentTournament?.name ||
                  currentTournament?.title ||
                  "Current tournament"
                )}`
              : "<br><strong>Tournament:</strong> None — general expense"
          }
        </div>
        <div
          id="expensePreviewReview"
          style="display:none;background:#eff6ff;border:1px solid #bfdbfe;padding:14px;border-radius:8px;margin-bottom:18px;min-width:0;overflow-wrap:anywhere;"
        >
          <h3 style="margin:0 0 12px;">Review Your Expense</h3>
          <div
            id="expensePreviewReviewContent"
            style="font-size:14px;line-height:1.8;overflow-wrap:anywhere;word-break:break-word;"
          ></div>
          <p style="margin:12px 0 0;color:#1d4ed8;font-size:13px;">
            Check these details before submitting. You can still edit the fields above.
          </p>
        </div>
        <div
          id="expensePreviewError"
          role="alert"
          style="display:none;color:#b91c1c;margin-bottom:12px;overflow-wrap:anywhere;"
        ></div>
        <div class="expense-preview-actions">
          <button
            type="button"
            id="expensePreviewCancel"
            class="expense-preview-cancel"
          >
            Cancel
          </button>
          <button
            type="button"
            id="expensePreviewReviewButton"
            class="expense-preview-review"
          >
            Review Details
          </button>
          <button
            type="submit"
            id="expensePreviewSubmit"
            class="expense-preview-submit"
          >
            Confirm &amp; Submit
          </button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(modal);
  const form = modal.querySelector("#expensePreviewForm");
  const cancelBtn = modal.querySelector("#expensePreviewCancel");
  const reviewBtn = modal.querySelector("#expensePreviewReviewButton");
  const submitBtn = modal.querySelector("#expensePreviewSubmit");
  const errorBox = modal.querySelector("#expensePreviewError");
  const reviewPanel = modal.querySelector("#expensePreviewReview");
  const reviewContent = modal.querySelector("#expensePreviewReviewContent");
  
  function isValidDate(value) {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return false;
    const [, year, month, day] = match;
    const date = new Date(
      Date.UTC(Number(year), Number(month) - 1, Number(day))
    );
    return (
      date.getUTCFullYear() === Number(year) &&
      date.getUTCMonth() === Number(month) - 1 &&
      date.getUTCDate() === Number(day)
    );
  }
  
  function getFormData() {
    return {
      description: form.elements.description.value.trim(),
      category: form.elements.category.value.trim(),
      amount: Number(form.elements.amount.value),
      recipient: form.elements.recipient.value.trim(),
      expense_date: form.elements.expense_date.value,
      notes: form.elements.notes.value.trim()
    };
  }
  
  function validateForm(data) {
    if (!data.description || !data.category) {
      return "Description and category are required.";
    }
    if (!Number.isSafeInteger(data.amount) || data.amount <= 0) {
      return "Enter a positive whole amount in naira.";
    }
    if (!isValidDate(data.expense_date)) {
      return "Enter a valid expense date.";
    }
    return null;
  }
  
  function showReview() {
    if (!form.reportValidity()) return false;
    const data = getFormData();
    const validationError = validateForm(data);
    if (validationError) {
      errorBox.textContent = validationError;
      errorBox.style.display = "block";
      return false;
    }
    reviewContent.innerHTML = `
      <div><strong>Description:</strong> ${escapeHtml(data.description)}</div>
      <div><strong>Category:</strong> ${escapeHtml(data.category)}</div>
      <div><strong>Amount:</strong> ₦${data.amount.toLocaleString("en-NG")}</div>
      <div><strong>Recipient:</strong> ${escapeHtml(data.recipient || "Not specified")}</div>
      <div><strong>Date:</strong> ${escapeHtml(data.expense_date)}</div>
      <div><strong>Notes:</strong> ${escapeHtml(data.notes || "None")}</div>
      <div><strong>Type:</strong> ${expenseType}</div>
      ${
        isTournamentExpense
          ? `<div><strong>Tournament:</strong> ${escapeHtml(
              currentTournament?.name ||
              currentTournament?.title ||
              "Current tournament"
            )}</div>`
          : "<div><strong>Tournament:</strong> None</div>"
      }
    `;
    reviewPanel.style.display = "block";
    errorBox.style.display = "none";
    reviewBtn.textContent = "Update Review";
    return true;
  }
  cancelBtn.addEventListener("click", () => {
    modal.remove();
  });
  modal.addEventListener("click", event => {
    if (event.target === modal) modal.remove();
  });
  reviewBtn.addEventListener("click", showReview);
  form.addEventListener("input", () => {
    reviewPanel.style.display = "none";
    reviewBtn.textContent = "Review Details";
    errorBox.style.display = "none";
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submitBtn.disabled) return;
    if (!showReview()) return;
    if (isTournamentExpense && currentTournament?.id !== tournamentId) {
      errorBox.textContent =
        "The current tournament has changed. Close this form and try again.";
      errorBox.style.display = "block";
      return;
    }
    const data = getFormData();
    const confirmed = confirm(
      `Submit this ${expenseType.toLowerCase()} for ₦${data.amount.toLocaleString("en-NG")}?`
    );
    if (!confirmed) return;
    const payload = {
      description: data.description,
      category: data.category,
      amount: data.amount,
      recipient: data.recipient || null,
      expense_date: data.expense_date,
      notes: data.notes || null
    };
    if (isTournamentExpense) {
      payload.tournament_id = tournamentId;
    }
    submitBtn.disabled = true;
    reviewBtn.disabled = true;
    cancelBtn.disabled = true;
    submitBtn.textContent = "Submitting...";
    errorBox.style.display = "none";
    showLoader();
    try {
      const response = await apiRequest(`${API}/financial/expenses`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${getToken()}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      if (!response) {
        submitBtn.disabled = false;
        reviewBtn.disabled = false;
        cancelBtn.disabled = false;
        submitBtn.textContent = "Confirm & Submit";
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to create expense.");
      }
      modal.remove();
      showAlert("Expense created successfully.");
      await loadFinancialExpenses();
    } catch (error) {
      errorBox.textContent =
        error.message || "Unable to create expense.";
      errorBox.style.display = "block";
      submitBtn.disabled = false;
      reviewBtn.disabled = false;
      cancelBtn.disabled = false;
      submitBtn.textContent = "Confirm & Submit";
    } finally {
      hideLoader();
    }
  });
}


let currentThumbnailMatch = null;
let currentThumbnailType = "match";
let currentThumbnailFilename = "";
let currentThumbnailShareText = "";
let thumbnailModalBound = false;

function initMatchThumbnailModalEvents() {
  if (thumbnailModalBound) return;
  thumbnailModalBound = true;
  
  const modal = document.getElementById("matchThumbnailModal");
  
  document.getElementById("closeMatchThumbnail")
    ?.addEventListener("click", closeMatchThumbnailModal);
  
  modal?.querySelector(".match-thumbnail-overlay")
    ?.addEventListener("click", closeMatchThumbnailModal);
  
  document.getElementById("downloadMatchThumbnail")
    ?.addEventListener("click", handleDownloadMatchThumbnail);
  
  document.getElementById("shareMatchThumbnail")
    ?.addEventListener("click", handleShareMatchThumbnail);
  
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && modal && !modal.hidden) {
      closeMatchThumbnailModal();
    }
  });
}

function openMatchThumbnailModal() {
  initMatchThumbnailModalEvents();
  
  const modal = document.getElementById("matchThumbnailModal");
  if (!modal) return;
  
  modal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeMatchThumbnailModal() {
  const modal = document.getElementById("matchThumbnailModal");
  if (!modal) return;
  
  modal.hidden = true;
  document.body.style.overflow = "";
  
  window.currentMatchThumbnail = null;
  window.currentMatchThumbnailData = null;
  currentThumbnailMatch = null;
}

function closeMatchThumbnail() {
  closeMatchThumbnailModal();
}

function setThumbnailModalTitle(title) {
  const heading = document.getElementById("matchThumbnailTitle");
  if (heading) heading.textContent = title;
}

async function openMatchThumbnail(match) {
  const preview = document.getElementById("matchThumbnailPreview");
  const downloadBtn = document.getElementById("downloadMatchThumbnail");
  const shareBtn = document.getElementById("shareMatchThumbnail");
  
  currentThumbnailType = "match";
  currentThumbnailMatch = match || null;
  
  setThumbnailModalTitle("Match Thumbnail");
  openMatchThumbnailModal();
  
  preview.innerHTML = `<div class="match-thumbnail-loader"></div>`;
  downloadBtn.disabled = true;
  shareBtn.disabled = true;
  
  try {
    const res = await apiRequest(
      `${API}/matches/${encodeURIComponent(match.id)}/thumbnail`,
      {
        headers: {
          Authorization: getToken()
        }
      }
    );
    
    if (!res) {
      throw new Error("Unable to connect. Please try again.");
    }
    
    let result;
    
    try {
      result = await res.json();
    } catch {
      throw new Error("The server returned an invalid response.");
    }
    
    if (!res.ok || !result.success) {
      throw new Error(result.message || "Unable to load match.");
    }
    
    const matchData = result.match || result.data || result;
    
    if (!matchData?.id) {
      throw new Error("Match information is incomplete.");
    }
    
    window.currentMatchThumbnailData = matchData;
    
    await renderMatchThumbnail(matchData);
    
  } catch (error) {
    console.error("Match thumbnail error:", error);
    
    preview.innerHTML = `
      <div class="match-thumbnail-error">
        Unable to load match thumbnail.
      </div>
    `;
    
    downloadBtn.disabled = true;
    shareBtn.disabled = true;
    
    showAlert(error.message || "Failed to load match thumbnail.");
  }
}

function getThumbnailFilename(match) {
  const home = String(
      match?.home_team?.owner?.username ||
      match?.home_team?.name ||
      "home"
    )
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  
  const away = String(
      match?.away_team?.owner?.username ||
      match?.away_team?.name ||
      "away"
    )
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  
  const idPart = match?.id ? `-${match.id}` : "";
  
  return `${home || "home"}-vs-${away || "away"}${idPart}.png`;
}

function dataUrlToBlob(dataUrl) {
  const parts = dataUrl.split(",");
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  
  return new Blob([bytes], { type: mime });
}

function handleDownloadMatchThumbnail() {
  const imageUrl = window.currentMatchThumbnail;
  if (!imageUrl) return;
  
  const link = document.createElement("a");
  link.href = imageUrl;
  link.download = currentThumbnailFilename || "galatico-esport.png";
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function handleShareMatchThumbnail() {
  const imageUrl = window.currentMatchThumbnail;
  if (!imageUrl) return;
  
  const shareBtn = document.getElementById("shareMatchThumbnail");
  const filename = currentThumbnailFilename || "galatico-esport.png";
  const blob = dataUrlToBlob(imageUrl);
  const file = new File([blob], filename, { type: "image/png" });
  
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: currentThumbnailType === "tournament" ?
          "Tournament Flyer" :
          "Match Thumbnail",
        text: currentThumbnailShareText,
        files: [file]
      });
      return;
    }
    
    if (navigator.share) {
      await navigator.share({
        title: currentThumbnailType === "champions" ?
  "Champions Thumbnail" :
  currentThumbnailType === "tournament" ?
  "Tournament Flyer" :
  "Match Thumbnail",
        text: currentThumbnailShareText,
        url: window.location.href
      });
      return;
    }
    
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob })
      ]);
      
      if (shareBtn) {
        const originalHtml = shareBtn.innerHTML;
        shareBtn.innerHTML = `<i class="fas fa-check"></i> Copied`;
        
        setTimeout(() => {
          shareBtn.innerHTML = originalHtml;
        }, 1800);
      }
      
      return;
    }
    
    handleDownloadMatchThumbnail();
    
  } catch (error) {
    if (error?.name !== "AbortError") {
      handleDownloadMatchThumbnail();
    }
  }
}


async function openTournamentFlyer(tournament) {
  const selectedTournament =
    tournament ||
    (typeof getCurrentTournament === "function"
      ? getCurrentTournament()
      : null);

  if (!selectedTournament) {
    showAlert("No tournament is currently selected.");
    return;
  }

  currentThumbnailType = "tournament";
  currentThumbnailMatch = null;

  setThumbnailModalTitle("Tournament Flyer");
  openMatchThumbnailModal();

  const preview = document.getElementById("matchThumbnailPreview");
  const downloadBtn = document.getElementById("downloadMatchThumbnail");
  const shareBtn = document.getElementById("shareMatchThumbnail");

  preview.innerHTML = `<div class="match-thumbnail-loader"></div>`;
  downloadBtn.disabled = true;
  shareBtn.disabled = true;

  try {
    await renderTournamentFlyer(selectedTournament);
  } catch (error) {
    console.error("Tournament flyer error:", error);

    preview.innerHTML = `
      <div class="match-thumbnail-error">
        Unable to generate tournament flyer.
      </div>
    `;

    downloadBtn.disabled = true;
    shareBtn.disabled = true;

    showAlert(error.message || "Failed to generate tournament flyer.");
  }
}


async function renderTournamentFlyer(tournament) {
  initMatchThumbnailModalEvents();

  const competition =
    (Array.isArray(myCompetitions)
      ? myCompetitions.find(
          item => String(item.id) === String(tournament.competition_id)
        )
      : null) ||
    (
      currentCompetition &&
      String(currentCompetition.id) === String(tournament.competition_id)
        ? currentCompetition
        : null
    );

  const tournamentName = String(
    competition?.name ||
    tournament.name ||
    "GALATICO eSPORT"
  ).toUpperCase();

  const season = String(tournament.season || "").toUpperCase();

  const registrationFee = Number(competition?.registration_fee);
  const adminFee = Number(competition?.admin_fee);

  const hasFee =
    Number.isFinite(registrationFee) &&
    Number.isFinite(adminFee);

  const totalFee = hasFee
    ? registrationFee + adminFee
    : null;

  const feeText = totalFee === null
    ? "CONTACT FOR FEE"
    : totalFee === 0
      ? "FREE ENTRY"
      : `₦${totalFee.toLocaleString("en-NG")}`;

  const isRegistrationOpen =
    String(tournament.registration_status || "")
      .trim()
      .toLowerCase() === "open";

  const registrationText = isRegistrationOpen
    ? "REGISTRATION NOW OPEN"
    : "REGISTRATION CLOSED";

  const capacity = Number(tournament.registration_capacity);

  const registered = Array.isArray(tournament.tournament_players)
    ? tournament.tournament_players.length
    : null;

  const capacityText =
    Number.isFinite(capacity) && capacity > 0 && registered !== null
      ? `${registered}/${capacity} REGISTERED`
      : Number.isFinite(capacity) && capacity > 0
        ? `${capacity} PLAYER SLOTS`
        : "OPEN TO PLAYERS";

  const formatDate = value => {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Africa/Lagos"
    }).toUpperCase();
  };

  const startDate = formatDate(tournament.start_date);
  const endDate = formatDate(tournament.end_date);

  const dateText = startDate && endDate
    ? `${startDate} - ${endDate}`
    : startDate || endDate || "";

  const [emblem, brandLogo] = await Promise.all([
    loadThumbnailImage(tournament.tournament_image),
    loadThumbnailImage("galaticoLogo1.png")
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;

  const ctx = canvas.getContext("2d");

  const fitText = (
    text,
    maxWidth,
    startSize,
    minSize,
    weight = "900"
  ) => {
    let size = startSize;

    ctx.font = `${weight} ${size}px 'Arial Black', Arial, sans-serif`;

    while (
      ctx.measureText(String(text)).width > maxWidth &&
      size > minSize
    ) {
      size--;
      ctx.font = `${weight} ${size}px 'Arial Black', Arial, sans-serif`;
    }

    return ctx.font;
  };

  const drawPitchBackground = () => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 720);
    gradient.addColorStop(0, "#176b38");
    gradient.addColorStop(0.5, "#0b542c");
    gradient.addColorStop(1, "#063c20");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1280, 720);

    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0
        ? "rgba(255,255,255,0.035)"
        : "rgba(0,0,0,0.035)";

      ctx.fillRect(i * 160, 0, 160, 720);
    }

    ctx.save();

    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 3;

    ctx.strokeRect(45, 25, 1190, 670);

    ctx.beginPath();
    ctx.moveTo(640, 25);
    ctx.lineTo(640, 695);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(640, 360, 105, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(640, 360, 5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.fill();

    ctx.strokeRect(45, 210, 175, 300);
    ctx.strokeRect(45, 275, 65, 170);

    ctx.strokeRect(1060, 210, 175, 300);
    ctx.strokeRect(1170, 275, 65, 170);

    ctx.restore();

    const overlay = ctx.createLinearGradient(0, 0, 0, 720);
    overlay.addColorStop(0, "rgba(2,8,5,0.68)");
    overlay.addColorStop(0.5, "rgba(2,8,5,0.52)");
    overlay.addColorStop(1, "rgba(2,8,5,0.82)");

    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, 1280, 720);
  };

  const drawCard = (x, y, width, height) => {
    ctx.fillStyle = "rgba(3,15,10,0.92)";
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 2;

    roundRect(ctx, x, y, width, height, 12);
    ctx.fill();
    ctx.stroke();
  };

  drawPitchBackground();

  ctx.fillStyle = "#eab308";
  ctx.fillRect(0, 0, 1280, 9);

  if (brandLogo) {
    const size = 55;
    const ratio = brandLogo.width / brandLogo.height;
    const width = ratio >= 1 ? size * ratio : size;
    const height = ratio >= 1 ? size : size / ratio;

    ctx.drawImage(brandLogo, 42, 30, width, height);
  }

  ctx.save();

  ctx.textAlign = "center";

  ctx.fillStyle = "#facc15";
  ctx.font = "bold 20px Arial";
  ctx.fillText("OFFICIAL TOURNAMENT", 640, 60);

  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = 12;
  ctx.font = fitText(tournamentName, 1080, 48, 25);
  ctx.fillText(tournamentName, 640, 125);

  if (season) {
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#facc15";
    ctx.font = "bold 27px Arial";
    ctx.fillText(season, 640, 165);
  }

  ctx.restore();

  if (emblem) {
    ctx.save();

    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 25;

    ctx.beginPath();
    ctx.arc(640, 290, 94, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = "#facc15";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(640, 290, 83, 0, Math.PI * 2);
    ctx.clip();

    const ratio = Math.min(
      160 / emblem.width,
      160 / emblem.height
    );

    const width = emblem.width * ratio;
    const height = emblem.height * ratio;

    ctx.drawImage(
      emblem,
      640 - width / 2,
      290 - height / 2,
      width,
      height
    );

    ctx.restore();
  } else {
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "#facc15";
    ctx.font = "900 100px Arial";
    ctx.fillText("G", 640, 325);
    ctx.restore();
  }

  ctx.save();
  ctx.textAlign = "center";

  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = 10;

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 36px 'Arial Black', Arial, sans-serif";
  ctx.fillText("COMPETE FOR GLORY", 640, 420);

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#facc15";
  ctx.font = "bold 27px Arial";
  ctx.fillText("TOP 4 CASH PRIZES", 640, 463);

  ctx.restore();

  drawCard(55, 490, 365, 105);
  drawCard(457, 490, 365, 105);
  drawCard(859, 490, 365, 105);

  ctx.save();
  ctx.textAlign = "center";

  ctx.fillStyle = "#facc15";
  ctx.font = "bold 19px Arial";
  ctx.fillText("REGISTRATION FEE", 237, 523);

  ctx.fillStyle = "#ffffff";
  ctx.font = fitText(feeText, 325, 35, 21);
  ctx.fillText(feeText, 237, 568);

  ctx.fillStyle = "#facc15";
  ctx.font = "bold 17px Arial";
  ctx.fillText("REGISTRATION STATUS", 640, 523);

  ctx.fillStyle = isRegistrationOpen ? "#4ade80" : "#fb7185";
  ctx.font = fitText(registrationText, 335, 27, 19);
  ctx.fillText(registrationText, 640, 568);

  ctx.fillStyle = "#facc15";
  ctx.font = "bold 17px Arial";
  ctx.fillText("TOURNAMENT CAPACITY", 1042, 523);

  ctx.fillStyle = "#ffffff";
  ctx.font = fitText(capacityText, 330, 29, 19);
  ctx.fillText(capacityText, 1042, 568);

  ctx.restore();

  ctx.save();
  ctx.textAlign = "center";

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 17px Arial";

  ctx.fillText(
    dateText || "GALATICO eSPORT",
    640,
    625
  );

  ctx.fillStyle = "#facc15";
  ctx.font = "bold 17px Arial";
  ctx.fillText(
    "TIKTOK  @GALATICOESPORT     |     YOUTUBE  @GALATICOESPORT",
    640,
    660
  );

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 17px Arial";
  ctx.fillText(
    "galaticoesport.pages.dev     |     WHATSAPP  09073166527",
    640,
    690
  );

  ctx.restore();

  const imageUrl = canvas.toDataURL("image/png");

  const preview = document.getElementById("matchThumbnailPreview");
  const image = document.createElement("img");

  image.src = imageUrl;
  image.alt = "Galatico eSport tournament flyer";

  preview.innerHTML = "";
  preview.appendChild(image);

  window.currentMatchThumbnail = imageUrl;

  currentThumbnailType = "tournament";

  currentThumbnailFilename =
    `${tournamentName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${season.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-flyer.png`;

  currentThumbnailShareText =
    `${tournamentName}${season ? ` — ${season}` : ""} | GALATICO eSPORT`;

  document.getElementById("downloadMatchThumbnail").disabled = false;
  document.getElementById("shareMatchThumbnail").disabled = false;
}




async function renderMatchThumbnail(match) {
  initMatchThumbnailModalEvents();

  currentThumbnailType = "match";
  currentThumbnailMatch = match || null;

  setThumbnailModalTitle("Match Thumbnail");

  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;

  const ctx = canvas.getContext("2d");

  const home = match.home_team;
  const away = match.away_team;

  const homePlayer = home?.owner?.username || "Home Player";
  const awayPlayer = away?.owner?.username || "Away Player";
  const homeTeamName = (home?.name || "Home Team").toUpperCase();
  const awayTeamName = (away?.name || "Away Team").toUpperCase();

  const isPlayed =
    Number(match.played) === 1 || match.played === true;

  const currentTournament =
    typeof getCurrentTournament === "function"
      ? await getCurrentTournament()
      : null;

  const tournamentName = String(
    (typeof currentTournament === "string"
      ? currentTournament
      : currentTournament?.name) || "GALATICO eSPORT TOURNAMENT"
  ).toUpperCase();

  const roundText = formatRoundLabel(match.round || match.match_type);

  const [
    homeImage,
    awayImage,
    brandLogo,
    youtubeIcon
  ] = await Promise.all([
    loadThumbnailImage(home?.owner?.profile_pic),
    loadThumbnailImage(away?.owner?.profile_pic),
    loadThumbnailImage("galaticoLogo1.png"),
    isPlayed
      ? Promise.resolve(null)
      : loadThumbnailImage("https://www.gstatic.com/youtube/img/branding/favicon/favicon_144x144.png")
  ]);

  const fitText = (text, maxWidth, startSize, minSize, weight = "900") => {
    let size = startSize;

    ctx.font = `${weight} ${size}px 'Arial Black', Arial, sans-serif`;

    while (ctx.measureText(text).width > maxWidth && size > minSize) {
      size -= 1;
      ctx.font = `${weight} ${size}px 'Arial Black', Arial, sans-serif`;
    }

    return ctx.font;
  };

  const bgGrad = ctx.createRadialGradient(640, 340, 40, 640, 360, 820);
  bgGrad.addColorStop(0, "#5c0912");
  bgGrad.addColorStop(0.45, "#1f0509");
  bgGrad.addColorStop(1, "#06070a");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1280, 720);

  ctx.save();
  ctx.globalCompositeOperation = "screen";

  const beamLeft = ctx.createLinearGradient(0, 0, 500, 720);
  beamLeft.addColorStop(0, "rgba(220, 38, 38, 0.2)");
  beamLeft.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = beamLeft;
  ctx.fillRect(0, 0, 640, 720);

  const beamRight = ctx.createLinearGradient(1280, 0, 780, 720);
  beamRight.addColorStop(0, "rgba(220, 38, 38, 0.2)");
  beamRight.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = beamRight;
  ctx.fillRect(640, 0, 640, 720);
  ctx.restore();

  drawEsportsPortrait(ctx, homeImage, 0, 55, 610, 665, homePlayer.toUpperCase(), "left");
  drawEsportsPortrait(ctx, awayImage, 670, 55, 610, 665, awayPlayer.toUpperCase(), "right");

  const bottomFade = ctx.createLinearGradient(0, 445, 0, 720);
  bottomFade.addColorStop(0, "rgba(6, 7, 10, 0)");
  bottomFade.addColorStop(0.6, "rgba(6, 7, 10, 0.85)");
  bottomFade.addColorStop(1, "#050507");
  ctx.fillStyle = bottomFade;
  ctx.fillRect(0, 445, 1280, 275);

  const topFade = ctx.createLinearGradient(0, 0, 0, 150);
  topFade.addColorStop(0, "rgba(5, 5, 7, 0.96)");
  topFade.addColorStop(0.7, "rgba(5, 5, 7, 0.65)");
  topFade.addColorStop(1, "rgba(5, 5, 7, 0)");
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, 1280, 150);

  drawCenterRoundEmblem(ctx, 640, 325, roundText);
  drawAngularAccents(ctx);

  ctx.save();

  const headerWidth = 1000;
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
  ctx.shadowBlur = 18;

  ctx.fillStyle = "#d4af37";
  ctx.fillRect(390, 22, 500, 2);

  ctx.fillStyle = "#ffffff";
  ctx.font = fitText(tournamentName, headerWidth, 38, 22);
  ctx.fillText(tournamentName, 640, 72);

  ctx.fillStyle = "rgba(212, 175, 55, 0.9)";
  ctx.fillRect(490, 88, 300, 2);

  ctx.restore();

  if (brandLogo) {
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 10;

    const logoSize = 54;
    const logoRatio = brandLogo.width / brandLogo.height;
    const drawW = logoRatio >= 1 ? logoSize * logoRatio : logoSize;
    const drawH = logoRatio >= 1 ? logoSize : logoSize / logoRatio;

    ctx.drawImage(brandLogo, 42, 26, drawW, drawH);
    ctx.restore();
  }

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 3;

  ctx.textAlign = "left";

  ctx.fillStyle = "#ffffff";
  ctx.font = fitText(homePlayer.toUpperCase(), 430, 42, 24);
  ctx.fillText(homePlayer.toUpperCase(), 65, 625);

  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 22px Arial, sans-serif";
  ctx.fillText(homeTeamName, 67, 658);

  ctx.textAlign = "right";

  ctx.fillStyle = "#ffffff";
  ctx.font = fitText(awayPlayer.toUpperCase(), 430, 42, 24);
  ctx.fillText(awayPlayer.toUpperCase(), 1215, 625);

  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 22px Arial, sans-serif";
  ctx.fillText(awayTeamName, 1213, 658);

  ctx.restore();

  ctx.save();
  ctx.textAlign = "center";

  if (isPlayed) {
    ctx.fillStyle = "rgba(10, 10, 14, 0.9)";
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 2;

    roundRect(ctx, 515, 565, 250, 82, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 56px 'Arial Black', Arial, sans-serif";
    ctx.fillText(
      `${match.home_score ?? 0} - ${match.away_score ?? 0}`,
      640,
      625
    );
  } else {
    const scheduleAt =
      match.scheduleAt ||
      match.scheduled_at ||
      match.schedule_at;

    const upcomingLabel = formatScheduleLabel(scheduleAt);

    ctx.fillStyle = "rgba(153, 27, 27, 0.94)";
    ctx.strokeStyle = "#fca5a5";
    ctx.lineWidth = 1.5;

    roundRect(ctx, 470, 582, 340, 52, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 21px 'Arial Black', Arial, sans-serif";
    ctx.fillText(upcomingLabel, 640, 616);
  }

  if (isPlayed) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#d4af37";
    ctx.font = "900 22px 'Arial Black', Arial, sans-serif";
    ctx.fillText("FT", 640, 674);
  } else {
    const youtubeText = "WATCH LIVE ON YOUTUBE";
    const youtubeHandle = "@galaticoesport";

    ctx.font = "bold 18px Arial";
    const labelWidth = ctx.measureText(youtubeText).width;

    ctx.font = "bold 20px Arial";
    const handleWidth = ctx.measureText(youtubeHandle).width;

    const iconSize = 28;
    const gap = 9;
    const spaceBetween = 12;

    const totalWidth =
      (youtubeIcon ? iconSize + gap : 0) +
      labelWidth +
      spaceBetween +
      handleWidth;

    const startX = (1280 - totalWidth) / 2;
    const youtubeY = 674;

    if (youtubeIcon) {
      ctx.drawImage(
        youtubeIcon,
        startX,
        youtubeY - iconSize + 2,
        iconSize,
        iconSize
      );
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px Arial";

    ctx.fillText(
      youtubeText,
      startX + (youtubeIcon ? iconSize + gap : 0),
      youtubeY
    );

    ctx.fillStyle = "#ff4b4b";
    ctx.font = "bold 20px Arial";

    ctx.fillText(
      youtubeHandle,
      startX +
        (youtubeIcon ? iconSize + gap : 0) +
        labelWidth +
        spaceBetween,
      youtubeY
    );
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.font = "900 16px 'Arial Black', Arial, sans-serif";
  ctx.fillText("GALATICO eSPORT", 640, 698);

  ctx.restore();

  const imageUrl = canvas.toDataURL("image/png");
  const preview = document.getElementById("matchThumbnailPreview");
  const image = document.createElement("img");

  image.src = imageUrl;
  image.alt = "Match thumbnail";

  preview.innerHTML = "";
  preview.appendChild(image);

  window.currentMatchThumbnail = imageUrl;

  currentThumbnailFilename = getThumbnailFilename(match);

  const homeLabel =
    match?.home_team?.owner?.username ||
    match?.home_team?.name ||
    "Home";

  const awayLabel =
    match?.away_team?.owner?.username ||
    match?.away_team?.name ||
    "Away";

  currentThumbnailShareText =
    `${homeLabel} vs ${awayLabel} — GALATICO eSPORT`;

  document.getElementById("downloadMatchThumbnail").disabled = false;
  document.getElementById("shareMatchThumbnail").disabled = false;
}
function showCurrentTournamentFlyer() {
  const tournament = getCurrentTournament();
  
  if (!tournament) {
    showAlert("No active tournament found.");
    return;
  }
  
  openTournamentFlyer(tournament);
}

function formatRoundLabel(rawRound) {
  const value = String(rawRound || "").trim();
  if (!value) return "MATCH";
  if (/^\d+$/.test(value)) return `ROUND ${value}`;
  return value.toUpperCase();
}


function formatScheduleLabel(scheduleAt) {
  if (!scheduleAt) return "UPCOMING";

  const date = new Date(scheduleAt);

  if (Number.isNaN(date.getTime())) {
    return String(scheduleAt).trim().toUpperCase() || "UPCOMING";
  }

  return date.toLocaleString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Lagos"
  }).toUpperCase();
}

function drawEsportsPortrait(ctx, image, x, y, width, height, username, side) {
  ctx.save();

  if (image) {
    const imgRatio = image.width / image.height;
    const boxRatio = width / height;
    let drawW, drawH, offsetX, offsetY;

    if (imgRatio > boxRatio) {
      drawH = height;
      drawW = height * imgRatio;
      offsetX = x + (width - drawW) / 2;
      offsetY = y;
    } else {
      drawW = width;
      drawH = width / imgRatio;
      offsetX = x;
      offsetY = y + (height - drawH) * 0.12;
    }

    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();

    ctx.drawImage(image, offsetX, offsetY, drawW, drawH);

    ctx.fillStyle = "rgba(8, 5, 7, 0.18)";
    ctx.fillRect(x, y, width, height);

    const innerFade = ctx.createLinearGradient(
      side === "left" ? x + width - 150 : x + 150,
      0,
      side === "left" ? x + width : x,
      0
    );
    innerFade.addColorStop(0, "rgba(15, 4, 6, 0)");
    innerFade.addColorStop(1, "rgba(12, 3, 5, 0.82)");
    ctx.fillStyle = innerFade;
    ctx.fillRect(x, y, width, height);
  } else {
    const centerX = x + width / 2;
    const centerY = y + height / 2 - 20;

    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    ctx.beginPath();
    ctx.arc(centerX, centerY, 150, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    ctx.font = "900 180px 'Arial Black', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(username || "?").charAt(0).toUpperCase(), centerX, centerY);
  }

  ctx.restore();
}

function drawCenterRoundEmblem(ctx, cx, cy, roundText) {
  ctx.save();

  ctx.fillStyle = "rgba(10, 4, 6, 0.72)";
  ctx.beginPath();
  ctx.arc(cx, cy, 130, 0, Math.PI * 2);
  ctx.fill();

  const slashGrad = ctx.createLinearGradient(cx + 70, cy - 210, cx - 70, cy + 210);
  slashGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
  slashGrad.addColorStop(0.5, "rgba(255, 240, 200, 0.9)");
  slashGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

  ctx.strokeStyle = slashGrad;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx + 65, cy - 210);
  ctx.lineTo(cx - 65, cy + 210);
  ctx.stroke();

  const goldGrad = ctx.createLinearGradient(0, cy - 90, 0, cy + 90);
  goldGrad.addColorStop(0, "#fff3b0");
  goldGrad.addColorStop(0.3, "#d4af37");
  goldGrad.addColorStop(0.65, "#996515");
  goldGrad.addColorStop(1, "#f3e5ab");

  const len = roundText.length;
  const fontSize = len <= 4 ? 115 : len <= 8 ? 64 : len <= 14 ? 42 : 32;

  ctx.font = `900 ${fontSize}px 'Arial Black', Impact, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;

  ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.05));
  ctx.strokeStyle = "rgba(255, 248, 220, 0.9)";
  ctx.strokeText(roundText, cx, cy);

  ctx.fillStyle = goldGrad;
  ctx.fillText(roundText, cx, cy);

  ctx.restore();
}

function drawAngularAccents(ctx) {
  ctx.save();
  ctx.shadowColor = "rgba(220, 38, 38, 0.6)";
  ctx.shadowBlur = 12;

  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.moveTo(0, 720);
  ctx.lineTo(140, 720);
  ctx.lineTo(45, 620);
  ctx.lineTo(0, 620);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#991b1b";
  ctx.beginPath();
  ctx.moveTo(160, 720);
  ctx.lineTo(240, 720);
  ctx.lineTo(130, 605);
  ctx.lineTo(105, 605);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.moveTo(1280, 720);
  ctx.lineTo(1140, 720);
  ctx.lineTo(1235, 620);
  ctx.lineTo(1280, 620);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#991b1b";
  ctx.beginPath();
  ctx.moveTo(1120, 720);
  ctx.lineTo(1040, 720);
  ctx.lineTo(1150, 605);
  ctx.lineTo(1175, 605);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function loadThumbnailImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);

    const image = new Image();
    image.crossOrigin = "anonymous";

    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);

    image.src = url;
  });
}



async function openChampionsThumbnail(tournament) {
  const selectedTournament =
    tournament ||
    (typeof getCurrentTournament === "function"
      ? getCurrentTournament()
      : null);

  if (!selectedTournament) {
    showAlert("No tournament is currently selected.");
    return;
  }

  currentThumbnailType = "champions";
  currentThumbnailMatch = null;

  setThumbnailModalTitle("Champions Thumbnail");
  openMatchThumbnailModal();

  const preview = document.getElementById("matchThumbnailPreview");
  const downloadBtn = document.getElementById("downloadMatchThumbnail");
  const shareBtn = document.getElementById("shareMatchThumbnail");

  preview.innerHTML = `<div class="match-thumbnail-loader"></div>`;
  downloadBtn.disabled = true;
  shareBtn.disabled = true;

  try {
    await renderChampionsThumbnail(selectedTournament);
  } catch (error) {
    console.error("Champions thumbnail error:", error);

    preview.innerHTML = `
      <div class="match-thumbnail-error">
        Unable to generate champions thumbnail.
      </div>
    `;

    downloadBtn.disabled = true;
    shareBtn.disabled = true;

    showAlert(error.message || "Failed to generate champions thumbnail.");
  }
}




function showCurrentTournamentChampionsThumbnail() {
  const tournament = getCurrentTournament();
  
  if (!tournament) {
    showAlert("No active tournament found.");
    return;
  }
  
  openChampionsThumbnail(tournament);
}


function drawCoverImage(ctx, img, x, y, width, height, focusY = 0.25) {
  if (!img || !img.width || !img.height) return;

  const imgRatio = img.width / img.height;
  const boxRatio = width / height;

  let drawWidth;
  let drawHeight;
  let offsetX;
  let offsetY;

  if (imgRatio > boxRatio) {
    drawHeight = height;
    drawWidth = height * imgRatio;
    offsetX = x + (width - drawWidth) / 2;
    offsetY = y;
  } else {
    drawWidth = width;
    drawHeight = width / imgRatio;
    offsetX = x;
    offsetY = y + (height - drawHeight) * focusY;
  }

  ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
}

function drawCoverImage(ctx, img, x, y, width, height, focusY = 0.25) {
  if (!img || !img.width || !img.height) return;

  const imgRatio = img.width / img.height;
  const boxRatio = width / height;

  let drawWidth;
  let drawHeight;
  let offsetX;
  let offsetY;

  if (imgRatio > boxRatio) {
    drawHeight = height;
    drawWidth = height * imgRatio;
    offsetX = x + (width - drawWidth) / 2;
    offsetY = y;
  } else {
    drawWidth = width;
    drawHeight = width / imgRatio;
    offsetX = x;
    offsetY = y + (height - drawHeight) * focusY;
  }

  ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
}

function drawCoverImage(ctx, img, x, y, width, height, focusY = 0.25) {
  if (!img || !img.width || !img.height) return;

  const imgRatio = img.width / img.height;
  const boxRatio = width / height;

  let drawWidth;
  let drawHeight;
  let offsetX;
  let offsetY;

  if (imgRatio > boxRatio) {
    drawHeight = height;
    drawWidth = height * imgRatio;
    offsetX = x + (width - drawWidth) / 2;
    offsetY = y;
  } else {
    drawWidth = width;
    drawHeight = width / imgRatio;
    offsetX = x;
    offsetY = y + (height - drawHeight) * focusY;
  }

  ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
}

function drawCoverImage(ctx, img, x, y, width, height, focusY = 0.25) {
  if (!img || !img.width || !img.height) return;

  const imgRatio = img.width / img.height;
  const boxRatio = width / height;

  let drawWidth;
  let drawHeight;
  let offsetX;
  let offsetY;

  if (imgRatio > boxRatio) {
    drawHeight = height;
    drawWidth = height * imgRatio;
    offsetX = x + (width - drawWidth) / 2;
    offsetY = y;
  } else {
    drawWidth = width;
    drawHeight = width / imgRatio;
    offsetX = x;
    offsetY = y + (height - drawHeight) * focusY;
  }

  ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
}



async function renderChampionsThumbnail(tournament) {
  initMatchThumbnailModalEvents();

  if (!tournament?.champion) {
    throw new Error("This tournament has no confirmed champion yet.");
  }

  const players = Array.isArray(tournament.tournament_players)
    ? tournament.tournament_players
    : [];

  const championPlayer = players.find(player =>
    String(player.team_id) === String(tournament.champion) ||
    String(player.user_id) === String(tournament.champion)
  );

  const username = String(championPlayer?.username || "").trim();

  if (!username) {
    throw new Error("Champion username could not be found.");
  }

  const displayName = username.toUpperCase();

  const tournamentName = String(
    tournament.name || "GALATICO eSPORT"
  ).toUpperCase();

  const season = String(tournament.season || "").toUpperCase();

  const [championImage, brandLogo] = await Promise.all([
    loadThumbnailImage(tournament.champion_profile_pic),
    loadThumbnailImage("galaticoLogo1.png")
  ]);

  const width = 1280;
  const height = 720;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");

  const background = ctx.createRadialGradient(
    860, 320, 60,
    640, 360, 880
  );
  background.addColorStop(0, "#3b2609");
  background.addColorStop(0.45, "#16110b");
  background.addColorStop(1, "#050609");

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = "rgba(234, 179, 8, 0.11)";
  ctx.lineWidth = 2;

  for (let i = -2; i < 11; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 155, 0);
    ctx.lineTo(i * 155 + 340, height);
    ctx.stroke();
  }

  const rightGlow = ctx.createRadialGradient(930, 330, 20, 930, 330, 360);
  rightGlow.addColorStop(0, "rgba(250, 204, 21, 0.22)");
  rightGlow.addColorStop(1, "rgba(250, 204, 21, 0)");
  ctx.fillStyle = rightGlow;
  ctx.fillRect(520, 0, 760, height);
  ctx.restore();

  ctx.fillStyle = "#eab308";
  ctx.fillRect(0, 0, width, 8);
  ctx.fillRect(0, height - 8, width, 8);

  const artX = 520;
  const artY = 8;
  const artW = 752;
  const artH = 704;

  if (championImage) {
    const artCanvas = document.createElement("canvas");
    artCanvas.width = artW;
    artCanvas.height = artH;

    const artCtx = artCanvas.getContext("2d");

    drawCoverImage(artCtx, championImage, 0, 0, artW, artH, 0.12);

    artCtx.globalCompositeOperation = "destination-in";

    const hMask = artCtx.createLinearGradient(0, 0, artW, 0);
    hMask.addColorStop(0.0, "rgba(0, 0, 0, 0.0)");
    hMask.addColorStop(0.26, "rgba(0, 0, 0, 0.35)");
    hMask.addColorStop(0.55, "rgba(0, 0, 0, 0.85)");
    hMask.addColorStop(0.88, "rgba(0, 0, 0, 0.72)");
    hMask.addColorStop(1.0, "rgba(0, 0, 0, 0.12)");

    artCtx.fillStyle = hMask;
    artCtx.fillRect(0, 0, artW, artH);

    const vMask = artCtx.createLinearGradient(0, 0, 0, artH);
    vMask.addColorStop(0.0, "rgba(0, 0, 0, 0.25)");
    vMask.addColorStop(0.16, "rgba(0, 0, 0, 1.0)");
    vMask.addColorStop(0.82, "rgba(0, 0, 0, 0.95)");
    vMask.addColorStop(1.0, "rgba(0, 0, 0, 0.08)");

    artCtx.fillStyle = vMask;
    artCtx.fillRect(0, 0, artW, artH);

    ctx.drawImage(artCanvas, artX, artY);
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.arc(920, 320, 175, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(234, 179, 8, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "rgba(234, 179, 8, 0.65)";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = "rgba(250, 204, 21, 0.75)";
    ctx.font = "900 140px 'Arial Black', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(displayName.charAt(0), 920, 320);
    ctx.restore();
  }

  if (brandLogo) {
    const logoSize = 58;
    const ratio = brandLogo.width / brandLogo.height;
    const logoW = ratio >= 1 ? logoSize * ratio : logoSize;
    const logoH = ratio >= 1 ? logoSize : logoSize / ratio;

    ctx.drawImage(brandLogo, 55, 34, logoW, logoH);
  }

  ctx.save();

  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(255, 255, 255, 0.35)";
  ctx.shadowBlur = 12;

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 27px 'Arial Black', Arial, sans-serif";
  ctx.fillText("GALATICO eSPORT", 640, 60);

  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = 14;
  ctx.textAlign = "left";

  let tournamentFontSize = 25;
  ctx.font = `900 ${tournamentFontSize}px Arial, sans-serif`;

  while (
    ctx.measureText(tournamentName).width > 540 &&
    tournamentFontSize > 16
  ) {
    tournamentFontSize--;
    ctx.font = `900 ${tournamentFontSize}px Arial, sans-serif`;
  }

  ctx.fillStyle = "#dce8f5";
  ctx.fillText(tournamentName, 55, 162);

  let nextY = 192;

  if (season) {
    ctx.fillStyle = "#facc15";
    ctx.font = "900 20px Arial, sans-serif";
    ctx.fillText(season, 55, nextY);
    nextY += 66;
  } else {
    nextY += 54;
  }

  ctx.textAlign = "left";
  ctx.font = "900 74px 'Arial Black', Arial, sans-serif";

  ctx.shadowColor = "#facc15";
  ctx.shadowBlur = 35;
  ctx.fillStyle = "#fff0a6";
  ctx.fillText("CHAMPIONS", 55, nextY);

  ctx.shadowColor = "rgba(234, 179, 8, 0.95)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#facc15";
  ctx.fillText("CHAMPIONS", 55, nextY);

  ctx.shadowBlur = 0;

  const barY = nextY + 22;
  const barGradient = ctx.createLinearGradient(58, 0, 300, 0);
  barGradient.addColorStop(0, "#fff0a6");
  barGradient.addColorStop(0.5, "#eab308");
  barGradient.addColorStop(1, "rgba(234, 179, 8, 0)");

  ctx.fillStyle = barGradient;
  ctx.fillRect(58, barY, 240, 5);

  ctx.restore();

  ctx.save();

  const namePlateX = 58;
  const namePlateY = 382;
  const namePlateW = 540;
  const namePlateH = 128;

  const nameBacking = ctx.createLinearGradient(
    namePlateX, 0,
    namePlateX + namePlateW, 0
  );

  nameBacking.addColorStop(0, "rgba(234, 179, 8, 0.16)");
  nameBacking.addColorStop(0.65, "rgba(15, 12, 8, 0.78)");
  nameBacking.addColorStop(1, "rgba(5, 6, 9, 0.0)");

  ctx.fillStyle = nameBacking;
  ctx.beginPath();
  ctx.roundRect(namePlateX, namePlateY, namePlateW, namePlateH, 12);
  ctx.fill();

  ctx.fillStyle = "#facc15";
  ctx.fillRect(namePlateX, namePlateY + 12, 6, namePlateH - 24);

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 16px Arial, sans-serif";
  ctx.fillText("TOURNAMENT WINNER", namePlateX + 22, namePlateY + 32);

  let championFontSize = 60;
  ctx.font = `900 ${championFontSize}px 'Arial Black', Arial, sans-serif`;

  const maxNameWidth = namePlateW - 44;

  while (
    ctx.measureText(displayName).width > maxNameWidth &&
    championFontSize > 28
  ) {
    championFontSize -= 2;
    ctx.font = `900 ${championFontSize}px 'Arial Black', Arial, sans-serif`;
  }

  ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 3;

  ctx.fillStyle = "#ffffff";
  ctx.fillText(displayName, namePlateX + 22, namePlateY + 96);

  const textWidth = Math.min(ctx.measureText(displayName).width, maxNameWidth);

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = "#facc15";
  ctx.fillRect(
    namePlateX + 22,
    namePlateY + 109,
    Math.min(textWidth, 240),
    4
  );

  ctx.restore();

  ctx.save();

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 16px Arial, sans-serif";
  ctx.fillText("OFFICIAL CHAMPION", 55, 688);

  ctx.textAlign = "right";
  ctx.fillStyle = "#eab308";
  ctx.fillText("GALATICOESPORT.PAGES.DEV", 1225, 688);

  ctx.restore();

  const imageUrl = canvas.toDataURL("image/png");

  const preview = document.getElementById("matchThumbnailPreview");
  const image = document.createElement("img");

  image.src = imageUrl;
  image.alt = `${username} - Tournament Champions`;

  preview.innerHTML = "";
  preview.appendChild(image);

  window.currentMatchThumbnail = imageUrl;

  currentThumbnailType = "champions";

  const safeUsername = username
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  currentThumbnailFilename =
    `${safeUsername || "champion"}-champions.png`;

  currentThumbnailShareText =
    `${username} - CHAMPIONS | ${tournamentName} ${season} | GALATICO eSPORT`;

  document.getElementById("downloadMatchThumbnail").disabled = false;
  document.getElementById("shareMatchThumbnail").disabled = false;
}



function comparisonSearchEscapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]
  );
}

function comparisonResultsEscape(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]
  );
}





async function checkLiveBroadcast(manual = false) {
  if (manual) showLoader();

  try {
    const token = getToken();

    if (!token) {
      throw new Error("Authentication required. Please log in again.");
    }

    const response = await fetch(
      `${API}/live/my-session`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Failed to check live broadcast."
      );
    }

    if (!result.broadcast) {
      if (manual) {
        showAlert("There are no active live broadcast invitations for you.");
      }

      return null;
    }

    const invitationAction = await showLiveInvitation(
      result.broadcast
    );

    console.log(
      "[Galatico Live] Invitation action:",
      invitationAction
    );

    return {
      broadcast: result.broadcast,
      action: invitationAction
    };
  } catch (error) {
    console.error("[Galatico Live] Check failed:", error);

    if (manual) {
      showAlert(
        error.message || "Unable to check for live broadcasts."
      );
    }

    return null;
  } finally {
    if (manual) hideLoader();
  }
}

async function showLiveInvitation(broadcast) {
  const homeTeam = broadcast.homeTeamName || "Home Team";
  const awayTeam = broadcast.awayTeamName || "Away Team";
  const selectedTeam = broadcast.selectedTeamName || "Your Team";
  const tournament = broadcast.tournamentName || "Tournament";
  const round = broadcast.roundName || "Round not specified";

  const message = [
    "GALATICO LIVE INVITATION",
    "",
    "Tournament: " + tournament,
    "Round: " + round,
    "Match: " + homeTeam + " vs " + awayTeam,
    "Your team: " + selectedTeam,
    "",
    "The tournament admin has invited you to stream this match live."
  ].join("\n");

  const accepted = await showConfirmModal(
    message,
    "Accept",
    "Decline"
  );

  if (accepted) {
    return "accepted";
  }

  const confirmed = await showConfirmModal(
    "Declining means you won't be streaming this match. The admin may need to invite you again if you change your mind.\n\nAre you sure you want to decline?",
    "I know",
    "Remind me Later"
  );

  return confirmed ? "declined" : "later";
}


async function initializePublicTournamentRoute() {

  const path = window.location.pathname;
if (path === "/" || path === "/index.html") {
  return false;
}
  const notFound = () => {
    showAlert("The page you're looking for could not be found. Please check the link or try again later.");
    return true;
  };

  if (path === "/hall-of-fame") {
    document.getElementById("competitionPage").style.display = "block";
    document.getElementById("homepageNav").style.display = "none";
    await openHallOfFame();
    return true;
  }

  if (path === "/global-rankings") {
    document.getElementById("competitionPage").style.display = "block";
    document.getElementById("homepageNav").style.display = "none";
    await showGlobalRankings();
    return true;
  }

  const parts = path.split("/").filter(Boolean);

if (parts.length === 0) return false;

if (parts.length < 2 || parts.length > 3) {
  return notFound();
}
  const [competitionSlug, tournamentSlug, section] = parts;

  if (section && !["table", "fixtures", "stats"].includes(section)) {
    return notFound();
  }

  try {
    const result = await getPublicTournament(
      decodeURIComponent(competitionSlug),
      decodeURIComponent(tournamentSlug)
    );

    if (!result) return notFound();

    document.getElementById("homepageNav").style.display = "none";

    currentCompetition = result.competition;
    window.publicTournamentSection = section || null;

    await openTournament(
      result.tournament.id,
      result.tournament,
      { publicView: true }
    );

    document.querySelector(".competition-page-header .back")?.style.setProperty("display", "none");
    document.querySelector("competition-season-selector")?.style.setProperty("display", "none");

    if (section === "table") {
      goToTablePage();
    } else if (section === "fixtures") {
      goToFixturePage();
    } else if (section === "stats") {
      goToStatPage();
    }

    return true;

  } catch (error) {
    console.error("Public tournament route error:", error);
    showAlert("The page you're looking for could not be found. Please check the link or try again later.");
    return true;
  }
}




async function loadSeasonRegistrationBanner() {
  const banner = document.getElementById("seasonRegistrationBanner");

  if (!banner) return;

  banner.style.display = "none";

  try {
    const token = getToken();

    if (!token) return;

    const response = await apiRequest(
      `${API}/season-registrations/available`,
      {
        method: "GET",
        headers: {
          Authorization: token
        }
      },
      () => loadSeasonRegistrationBanner()
    );

    if (!response) return;

    const result = await response.json();

    if (!response.ok || !result.success) return;

    const availableSeasons = Array.isArray(result.seasons)
      ? result.seasons
      : [];

    if (!availableSeasons.length) return;

    const season = availableSeasons[0];

    document.getElementById("seasonBannerTitle").textContent =
      season.tournament_name || `Season ${season.season}`;

    document.getElementById("seasonBannerCompetition").textContent =
      season.competition_name || "Galatico eSports";

    const amount = Number(season.total_amount || 0);

    document.getElementById("seasonBannerAmount").textContent =
      `Registration fee: ₦${amount.toLocaleString("en-NG")}`;

    document.getElementById("seasonBannerSpaces").textContent =
      season.available_spaces != null
        ? `${season.available_spaces} spaces available`
        : "Registration open";

    banner.style.display = "flex";

  } catch (error) {
    console.error("Season banner error:", error);
    banner.style.display = "none";
  }
}

function updateCreateAccountBanner() {
  const banner = document.getElementById("createAccountBanner");

  if (!banner) return;

  const user = getCurrentUser();

  banner.style.display =
    user?.role === "guest" ? "flex" : "none";
}

function initGalaticoPromoBanners() {
  updateCreateAccountBanner();
  loadSeasonRegistrationBanner();
}

async function handleSeasonBannerClick() {
  const user = getCurrentUser();

  if (!user || user.role === "guest") {
    const confirmed = await showConfirmModal(
      "You need a Galatico account to register for a season. Would you like to create your free account now?",
      "CREATE ACCOUNT",
      "LATER"
    );

    if (confirmed) {
      goToRegisterPage();
    }

    return;
  }

  openSeasonRegistration();
}



window.addEventListener("load", async () => {
  const currentYear = new Date().getFullYear();

  document.getElementById("galaticoFooterYear").textContent = currentYear;
  document.getElementById("galaticoFooterYear2").textContent = currentYear;

  showLoader();

  try {
    if (localStorage.getItem(LOGOUT_RELOAD_KEY) === "true") {
      localStorage.removeItem(LOGOUT_RELOAD_KEY);
      goToLoginPage();
      document.querySelector(".auth-close")?.style.setProperty("display", "none");

      return;
    }

    const loggedIn = await verifySession();
      initGalaticoPromoBanners();
    if (!loggedIn) {
      goToLoginPage();
      return;
    }

    hideAllPages();

    const isPublicRoute = await initializePublicTournamentRoute();

    if (!isPublicRoute) {
      await goToCompetitionPage();
    }

    hideLoader();

    registerSW();
    checkNotificationSubscription();
    bindSeasonRegistrationEvents();

    loadMyCompetitions();
    await renderCompetitionList();
    handlePaymentReturn();
    offerBiometricLogin();
    setupCompetitionNavigation();
    setupStandingsFilters();

  } catch (error) {
    console.error("Application initialization error:", error);
  } finally {
    hideLoader();
  }
});
