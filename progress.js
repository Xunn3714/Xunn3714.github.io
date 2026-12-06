(() => {
    const STORAGE_KEY = "wpi_pending_puzzles_v2";
    const SUPABASE_URL = "https://iqmopypqjrpcxkwfvufh.supabase.co";
    const API_KEY = "sb_publishable_RFCOzAUH3LHKFFotX_1MIA_-uZ_pZpx";

    const validIds = ["innovation", "fuller", "unity", "library", "ak"];
    const puzzlePages = Object.fromEntries(validIds.map(id => [`${id}.html`, id]));
    const puzzlePage = window.location.pathname.split("/").pop();
    const currentPuzzleId = puzzlePages[puzzlePage];
    const digitIndex = Object.fromEntries(validIds.map((id, index) => [id, index]));
    let loginDialog;
    let completionDialog;

    function initPuzzleDialogs() {
        if (!currentPuzzleId) return;

        const loginUrl = `login.html?next=${puzzlePage}`;
        loginDialog = document.createElement("dialog");
        loginDialog.className = "puzzle-dialog";
        loginDialog.id = "puzzle-login-dialog";
        loginDialog.setAttribute("aria-labelledby", "puzzle-login-title");
        loginDialog.innerHTML = `
            <div class="puzzle-dialog-content">
                <span class="puzzle-dialog-symbol" aria-hidden="true">✦</span>
                <p class="puzzle-dialog-eyebrow">Before you begin</p>
                <h2 id="puzzle-login-title">Save your discovery</h2>
                <p>Log in so the hidden digit you earn is saved to your account. You can return to this puzzle after signing in.</p>
                <div class="puzzle-dialog-actions">
                    <a class="puzzle-dialog-primary" href="${loginUrl}">Log in</a>
                    <button class="puzzle-dialog-secondary" type="button" id="puzzle-continue-guest">Continue as guest</button>
                </div>
            </div>`;

        completionDialog = document.createElement("dialog");
        completionDialog.className = "puzzle-dialog";
        completionDialog.id = "puzzle-completion-dialog";
        completionDialog.setAttribute("aria-labelledby", "puzzle-completion-title");
        completionDialog.innerHTML = `
            <div class="puzzle-dialog-content">
                <span class="puzzle-dialog-symbol" aria-hidden="true">★</span>
                <p class="puzzle-dialog-eyebrow">Puzzle complete</p>
                <h2 id="puzzle-completion-title">Puzzle complete!</h2>
                <p id="puzzle-completion-message">You completed this puzzle.</p>
                <strong class="puzzle-digit-reveal" id="puzzle-digit-reveal" hidden></strong>
                <p id="puzzle-save-message"></p>
                <p>Return to the main page to find hints for the other puzzle locations.</p>
                <div class="puzzle-dialog-actions">
                    <a class="puzzle-dialog-primary" href="index.html">Go to main page</a>
                    <a class="puzzle-dialog-secondary" id="puzzle-completion-login" href="${loginUrl}" hidden>Log in to save</a>
                </div>
            </div>`;

        document.body.append(loginDialog, completionDialog);
        loginDialog.querySelector("#puzzle-continue-guest")
            .addEventListener("click", () => loginDialog.close());

        if (!sessionStorage.getItem("player_session") ||
            !sessionStorage.getItem("player_username")) {
            loginDialog.showModal();
        }
    }

    async function getEarnedDigit(puzzleId, token) {
        try {
            const response = await fetch(
                `${SUPABASE_URL}/functions/v1/get-player-progress`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "apikey": API_KEY,
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({})
                }
            );
            if (!response.ok) return null;

            const data = await response.json();
            const digits = data?.hidden_digits ?? data?.progress?.hidden_digits;
            const digit = Array.isArray(digits) && digits.length === validIds.length
                ? digits[digitIndex[puzzleId]]
                : null;
            return /^[0-9]$/.test(String(digit)) ? String(digit) : null;
        } catch (error) {
            console.error("Unable to load earned digit:", error);
            return null;
        }
    }

    function showCompletion(digit, saveMessage, needsLogin) {
        if (!completionDialog) return;

        const message = completionDialog.querySelector("#puzzle-completion-message");
        const digitReveal = completionDialog.querySelector("#puzzle-digit-reveal");
        message.textContent = needsLogin
            ? "You completed this puzzle. Log in to reveal your hidden digit."
            : digit === null
                ? "You completed this puzzle. Your hidden digit is not available from the server yet."
                : "You completed this puzzle. Your hidden digit is:";
        digitReveal.hidden = digit === null;
        digitReveal.textContent = digit ?? "";
        digitReveal.setAttribute("aria-label", digit === null ? "" : `Hidden digit ${digit}`);
        completionDialog.querySelector("#puzzle-save-message").textContent = saveMessage;
        completionDialog.querySelector("#puzzle-completion-login").hidden = !needsLogin;
        completionDialog.showModal();
    }

    function getStorageKey(username) {
        return username
            ? `${STORAGE_KEY}:user:${encodeURIComponent(username)}`
            : `${STORAGE_KEY}:guest`;
    }

    function getPending(key) {
        try {
            const data = JSON.parse(localStorage.getItem(key) || "{}");

            return data && typeof data === "object" && !Array.isArray(data)
                ? data
                : {};
        } catch {
            return {};
        }
    }

    function queue(puzzleId, payload) {
        if (!validIds.includes(puzzleId)) {
            throw new Error("Invalid puzzle ID.");
        }

        const username = sessionStorage.getItem("player_session")
            ? sessionStorage.getItem("player_username")
            : null;

        const key = getStorageKey(username);
        const pending = getPending(key);

        pending[puzzleId] = {
            ...payload,
            puzzle_id: puzzleId
        };

        localStorage.setItem(key, JSON.stringify(pending));
    }

    async function sync() {
        const token = sessionStorage.getItem("player_session");
        const username = sessionStorage.getItem("player_username");

        if (!token || !username) return [];

        const userKey = getStorageKey(username);
        const guestKey = getStorageKey(null);

        // Transfer guest progress to the current account.
        const guestPending = getPending(guestKey);

        if (Object.keys(guestPending).length > 0) {
            const pending = {
                ...guestPending,
                ...getPending(userKey)
            };

            localStorage.setItem(userKey, JSON.stringify(pending));
            localStorage.removeItem(guestKey);
        }

        const saved = [];

        for (const [puzzleId, payload] of Object.entries(getPending(userKey))) {
            if (sessionStorage.getItem("player_session") !== token) {
                break;
            }

            try {
                const response = await fetch(
                    `${SUPABASE_URL}/functions/v1/complete-puzzle`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "apikey": API_KEY,
                            "Authorization": `Bearer ${token}`
                        },
                        body: JSON.stringify(payload)
                    }
                );

                if (response.status === 401) {
                    if (sessionStorage.getItem("player_session") === token) {
                        sessionStorage.removeItem("player_session");
                        sessionStorage.removeItem("player_username");
                    }

                    break;
                }

                if (!response.ok) continue;

                const pending = getPending(userKey);

                if (
                    JSON.stringify(pending[puzzleId]) ===
                    JSON.stringify(payload)
                ) {
                    delete pending[puzzleId];

                    localStorage.setItem(
                        userKey,
                        JSON.stringify(pending)
                    );
                }

                saved.push(puzzleId);

            } catch (error) {
                console.error(`Unable to sync ${puzzleId}:`, error);
            }
        }

        return saved;
    }

    let completionInProgress = false;

    async function complete(puzzleId, payload, status, successClass = "win") {
        if (completionInProgress) return;

        completionInProgress = true;
        // Temporarily disable available buttons and inputs.
        const controls = [
            ...document.querySelectorAll(
                "button:not(:disabled), input:not(:disabled)"
            )
        ];

        controls.forEach(control => control.disabled = true);

        try {
            queue(puzzleId, payload);

            status.classList.add(successClass);
            status.style.whiteSpace = "pre-line";
            status.style.textAlign = "center";
            status.style.width = "100%";

            if (puzzleId === "ak" || puzzleId === "fuller") {
                status.parentElement.style.flexDirection = "column";
            }

            if (!sessionStorage.getItem("player_session")) {
                status.textContent = "Puzzle solved. Log in to save your progress and reveal your digit.";
                showCompletion(null, "Your solution is stored in this browser until you log in.", true);
                return;
            }

            status.textContent =
                "Congratulations!\n" +
                "You completed the puzzle!\n\n" +
                "Saving your progress...";

            const saved = await sync();

            if (
                !saved.includes(puzzleId) &&
                !sessionStorage.getItem("player_session")
            ) {
                status.textContent = "Puzzle solved. Please log in again to save your progress.";
                showCompletion(null, "Your login session expired. Your solution is stored in this browser.", true);
                return;
            }

            if (!saved.includes(puzzleId)) {
                status.textContent =
                    "Puzzle solved, but progress could not be saved.\n" +
                    "Your solution is stored locally.";
                showCompletion(null, "Your solution is stored in this browser. Visit the main page later to retry saving it.", false);
                return;
            }

            status.textContent = "Puzzle complete! Your progress has been saved.";
            const digit = await getEarnedDigit(puzzleId, sessionStorage.getItem("player_session"));
            showCompletion(digit, digit === null
                ? "Progress saved. Your hidden digit is not available from the server yet."
                : "Your progress has been saved to your account.", false);

        } catch (error) {
            console.error("Unable to process progress:", error);

            status.textContent =
                "Puzzle solved, but progress could not be processed.";
            showCompletion(null, "Your solution could not be processed. Please try again later.", false);

        } finally {
            completionInProgress = false;
            controls.forEach(control => control.disabled = false);
        }
    }

    function getPendingIds() {
        const token = sessionStorage.getItem("player_session");
        const username = sessionStorage.getItem("player_username");

        const guestPending = getPending(getStorageKey(null));

        const userPending = token && username
            ? getPending(getStorageKey(username))
            : {};

        return validIds.filter(puzzleId =>
            Object.hasOwn(guestPending, puzzleId) ||
            Object.hasOwn(userPending, puzzleId)
        );
    }

    window.PendingPuzzleProgress = {
        queue,
        sync,
        complete,
        getPendingIds
    };

    initPuzzleDialogs();

})();
