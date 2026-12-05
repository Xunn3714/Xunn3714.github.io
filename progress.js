(() => {
    const STORAGE_KEY = "wpi_pending_puzzles_v2";
    const SUPABASE_URL = "https://iqmopypqjrpcxkwfvufh.supabase.co";
    const API_KEY = "sb_publishable_RFCOzAUH3LHKFFotX_1MIA_-uZ_pZpx";

    const validIds = ["innovation", "fuller", "unity", "library", "ak"];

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
        let redirecting = false;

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
                status.textContent =
                    "Congratulations!\n" +
                    "You completed the puzzle!\n\n" +
                    "You are not logged in.\n" +
                    "Saving your progress...";

                redirecting = true;

                window.setTimeout(() => {
                    window.location.href =
                        `login.html?next=${puzzleId}.html`;
                }, 3000);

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
                status.textContent =
                    "Congratulations!\n" +
                    "You completed the puzzle!\n\n" +
                    "Your login session has expired.\n" +
                    "Please log in again to save your progress.";

                redirecting = true;

                window.setTimeout(() => {
                    window.location.href =
                        `login.html?next=${puzzleId}.html`;
                }, 3000);

                return;
            }

            if (!saved.includes(puzzleId)) {
                status.textContent =
                    "Puzzle solved, but progress could not be saved.\n" +
                    "Your solution is stored locally.";
                return;
            }

            status.textContent =
                "Congratulations!\n" +
                "Your progress has been saved!\n\n" +
                "Returning to the main page in 3 seconds...";

            redirecting = true;

            window.setTimeout(() => {
                window.location.href = "index.html";
            }, 3000);

        } catch (error) {
            console.error("Unable to process progress:", error);

            status.textContent =
                "Puzzle solved, but progress could not be processed.";

        } finally {
            if (!redirecting) {
                completionInProgress = false;

                controls.forEach(control => control.disabled = false);
            }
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

})();
