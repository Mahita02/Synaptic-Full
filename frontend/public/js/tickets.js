import { auth, db } from "./firebaseConfig.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

import {
    doc,
    getDoc
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";


let currentUser = null;
let userOrgId = null;
let allTickets = [];
let selectedTicketId = null;


/* =========================================================
   HELPERS
========================================================= */

function escapeHTML(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function getWebsiteTickets() {
    try {
        const tickets = JSON.parse(
            localStorage.getItem("synapticTickets") || "[]"
        );

        return Array.isArray(tickets) ? tickets : [];
    } catch (error) {
        console.error("Failed reading tickets:", error);
        return [];
    }
}


function saveWebsiteTickets(tickets) {
    localStorage.setItem(
        "synapticTickets",
        JSON.stringify(tickets)
    );

    window.dispatchEvent(
        new CustomEvent("synapticTicketsUpdated")
    );
}


function normalizeStatus(rawStatus) {
    const status = String(rawStatus || "open")
        .toLowerCase()
        .trim();

    if (status.includes("progress")) {
        return "in_progress";
    }

    if (
        status.includes("closed") ||
        status.includes("resolved") ||
        status.includes("done")
    ) {
        return "closed";
    }

    return "open";
}


function normalizePriority(rawPriority) {
    const priority = String(rawPriority || "medium")
        .toLowerCase()
        .trim();

    if (
        ["critical", "high", "medium", "low"].includes(priority)
    ) {
        return priority;
    }

    return "medium";
}


function formatStatus(status) {
    if (status === "in_progress") {
        return "IN PROGRESS";
    }

    if (status === "closed") {
        return "CLOSED";
    }

    return "OPEN";
}


function generateTicketId() {
    return "ST-" +
        Date.now()
            .toString()
            .slice(-6);
}


/* =========================================================
   AUTH
========================================================= */

onAuthStateChanged(auth, async user => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    currentUser = user;

    setUserProfile(user);

    try {
        const profileSnapshot = await getDoc(
            doc(db, "profiles", user.uid)
        );

        if (profileSnapshot.exists()) {
            userOrgId =
                profileSnapshot.data().org_id || null;
        }
    } catch (error) {
        console.error("Could not load profile:", error);
    }

    setupCreateTicket();
    setupLogout();
    setupLiveUpdates();

    loadTickets();

    openTicketFromURL();
});


/* =========================================================
   PROFILE
========================================================= */

function setUserProfile(user) {
    const email = user.email || "Synaptic User";
    const initial = email.charAt(0).toUpperCase();

    [
        "userEmail",
        "sidebarUserEmail",
        "topbarUserEmail"
    ].forEach(id => {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = email;
        }
    });

    [
        "userInitial",
        "sidebarAvatar",
        "topbarAvatar"
    ].forEach(id => {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = initial;
        }
    });
}


/* =========================================================
   LOAD TICKETS
========================================================= */

function loadTickets() {
    const storedTickets = getWebsiteTickets();

    allTickets = storedTickets.filter(ticket => {
        if (!userOrgId) {
            return true;
        }

        return !ticket.org_id || ticket.org_id === userOrgId;
    });

    allTickets.sort((a, b) => {
        return (
            new Date(b.created_at || 0).getTime() -
            new Date(a.created_at || 0).getTime()
        );
    });

    renderTicketStats();
    renderTickets();
}


/* =========================================================
   STATS
========================================================= */

function renderTicketStats() {
    const counts = {
        open: 0,
        in_progress: 0,
        closed: 0
    };

    allTickets.forEach(ticket => {
        counts[normalizeStatus(ticket.status)]++;
    });

    const openEl =
        document.getElementById("openTicketCount");

    const progressEl =
        document.getElementById("progressTicketCount");

    const closedEl =
        document.getElementById("closedTicketCount");

    const totalEl =
        document.getElementById("totalTicketCount");

    if (openEl) {
        openEl.textContent = counts.open;
    }

    if (progressEl) {
        progressEl.textContent = counts.in_progress;
    }

    if (closedEl) {
        closedEl.textContent = counts.closed;
    }

    if (totalEl) {
        totalEl.textContent = allTickets.length;
    }
}


/* =========================================================
   RENDER TICKET LIST
========================================================= */

function renderTickets() {
    const container =
        document.getElementById("ticketsContainer");

    if (!container) {
        console.error(
            "ticketsContainer was not found in tickets.html"
        );
        return;
    }

    if (!allTickets.length) {
        container.innerHTML = `
            <div class="activity-item">
                No support tickets yet.
                RAG escalated requests will appear here automatically.
            </div>
        `;
        return;
    }

    container.innerHTML = allTickets.map(ticket => {
        const status =
            normalizeStatus(ticket.status);

        const priority =
            normalizePriority(ticket.priority);

        return `
            <div
                class="activity-item ticket-row"
                data-ticket-id="${escapeHTML(ticket.id)}"
                style="
                    display:flex;
                    justify-content:space-between;
                    align-items:center;
                    gap:20px;
                    cursor:pointer;
                "
            >

                <div>

                    <strong>
                        ${escapeHTML(ticket.id)}
                    </strong>

                    <div style="margin-top:5px;">
                        ${escapeHTML(
                            ticket.title ||
                            ticket.question ||
                            "Support Request"
                        )}
                    </div>

                    <div
                        style="
                            margin-top:5px;
                            font-size:11px;
                            opacity:.65;
                        "
                    >
                        ${escapeHTML(
                            ticket.created_by_email ||
                            ticket.employee ||
                            "Unknown User"
                        )}
                    </div>

                </div>


                <div style="text-align:right;">

                    <span class="status-badge ${status}">
                        ${formatStatus(status)}
                    </span>

                    <div
                        style="
                            margin-top:7px;
                            font-size:10px;
                            text-transform:uppercase;
                            opacity:.65;
                        "
                    >
                        ${escapeHTML(priority)}
                    </div>

                </div>

            </div>
        `;
    }).join("");

    document
        .querySelectorAll(".ticket-row")
        .forEach(row => {

            row.addEventListener("click", () => {

                openTicketDetails(
                    row.dataset.ticketId
                );

            });

        });
}


/* =========================================================
   CREATE MANUAL TICKET
========================================================= */

function setupCreateTicket() {
    const createButton =
        document.getElementById("createTicketBtn");

    if (!createButton) {
        return;
    }

    createButton.addEventListener(
        "click",
        createManualTicket
    );
}


function createManualTicket() {
    const titleInput =
        document.getElementById("ticketTitle");

    if (!titleInput) {
        console.error(
            "ticketTitle input was not found."
        );
        return;
    }

    const title =
        titleInput.value.trim();

    if (!title) {
        return;
    }

    const tickets =
        getWebsiteTickets();

    const newTicket = {

        id:
            generateTicketId(),

        title:
            title,

        question:
            title,

        rag_answer:
            "",

        sources:
            [],

        ticket_required:
            false,

        org_id:
            userOrgId,

        created_by_uid:
            currentUser?.uid || null,

        created_by_email:
            currentUser?.email ||
            "Unknown User",

        employee:
            currentUser?.email ||
            "Unknown User",

        category:
            "Manual Request",

        priority:
            "medium",

        status:
            "open",

        source:
            "Manual Ticket",

        created_at:
            new Date().toISOString(),

        updated_at:
            new Date().toISOString()
    };

    tickets.unshift(newTicket);

    saveWebsiteTickets(tickets);

    titleInput.value = "";

    loadTickets();
}


/* =========================================================
   OPEN TICKET DETAILS
========================================================= */

function openTicketDetails(ticketId) {
    const ticket = allTickets.find(
        item => item.id === ticketId
    );

    if (!ticket) {
        return;
    }

    selectedTicketId =
        ticket.id;


    setElementText(
        "ticketDetailId",
        ticket.id
    );


    setElementText(
        "ticketDetailTitle",
        ticket.title ||
        ticket.question ||
        "Support Request"
    );


    setElementText(
        "ticketDetailQuestion",
        ticket.question ||
        "No request information available."
    );


    setElementText(
        "ticketDetailAnswer",
        ticket.rag_answer ||
        "No RAG answer available."
    );


    setElementText(
        "ticketDetailEmployee",
        ticket.created_by_email ||
        ticket.employee ||
        "Unknown User"
    );


    setElementText(
        "ticketDetailCategory",
        ticket.category ||
        "Knowledge Gap"
    );


    setElementText(
        "ticketDetailPriority",
        normalizePriority(
            ticket.priority
        ).toUpperCase()
    );


    setElementText(
        "ticketDetailStatus",
        formatStatus(
            normalizeStatus(
                ticket.status
            )
        )
    );


    renderTicketSources(
        ticket.sources
    );


    const detailPanel =
        document.getElementById(
            "ticketDetailPanel"
        );


    /*
    CHANGED:
    Open the ticket detail modal correctly.
    */

    if (detailPanel) {

        detailPanel.style.display =
            "flex";

        detailPanel.classList.add(
            "show"
        );

    } else {

        alert(
            `Ticket: ${ticket.id}\n\n` +
            `Request: ${ticket.question || ticket.title}\n\n` +
            `RAG Answer: ${ticket.rag_answer || "No answer"}\n\n` +
            `Status: ${formatStatus(normalizeStatus(ticket.status))}`
        );

    }
}


function setElementText(id, value) {
    const element =
        document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}


function renderTicketSources(sources) {
    const sourceContainer =
        document.getElementById(
            "ticketDetailSources"
        );

    if (!sourceContainer) {
        return;
    }

    if (
        !Array.isArray(sources) ||
        !sources.length
    ) {
        sourceContainer.textContent =
            "No sources returned by RAG.";

        return;
    }

    sourceContainer.innerHTML =
        sources
            .map(source => `
                <div>
                    • ${escapeHTML(source)}
                </div>
            `)
            .join("");
}


/* =========================================================
   UPDATE TICKET STATUS
========================================================= */

window.updateSelectedTicketStatus =
function(newStatus) {

    if (!selectedTicketId) {
        return;
    }


    const normalizedStatus =
        normalizeStatus(newStatus);


    const tickets =
        getWebsiteTickets();


    const ticketIndex =
        tickets.findIndex(
            ticket =>
                ticket.id === selectedTicketId
        );


    if (ticketIndex === -1) {
        return;
    }


    tickets[ticketIndex].status =
        normalizedStatus;


    tickets[ticketIndex].updated_at =
        new Date().toISOString();


    saveWebsiteTickets(tickets);


    loadTickets();


    openTicketDetails(
        selectedTicketId
    );
};


/* =========================================================
   DELETE TICKET
========================================================= */

window.deleteSelectedTicket =
function() {

    if (!selectedTicketId) {
        return;
    }


    const shouldDelete =
        confirm(
            "Delete this ticket?"
        );


    if (!shouldDelete) {
        return;
    }


    const tickets =
        getWebsiteTickets()
            .filter(
                ticket =>
                    ticket.id !==
                    selectedTicketId
            );


    saveWebsiteTickets(tickets);


    selectedTicketId =
        null;


    const detailPanel =
        document.getElementById(
            "ticketDetailPanel"
        );


    /*
    CHANGED:
    Remove modal class and hide it.
    */

    if (detailPanel) {

        detailPanel.classList.remove(
            "show"
        );

        detailPanel.style.display =
            "none";

    }


    loadTickets();
};


/* =========================================================
   OPEN TICKET FROM DASHBOARD URL
========================================================= */

function openTicketFromURL() {
    const params =
        new URLSearchParams(
            window.location.search
        );


    const ticketId =
        params.get("ticket");


    if (!ticketId) {
        return;
    }


    openTicketDetails(
        ticketId
    );
}


/* =========================================================
   LIVE UPDATES
========================================================= */

function setupLiveUpdates() {

    window.addEventListener(
        "storage",
        event => {

            if (
                event.key ===
                "synapticTickets"
            ) {

                loadTickets();

            }

        }
    );


    window.addEventListener(
        "synapticTicketsUpdated",
        loadTickets
    );


    window.addEventListener(
        "focus",
        loadTickets
    );


    window.addEventListener(
        "pageshow",
        loadTickets
    );
}


/* =========================================================
   LOGOUT
========================================================= */

function setupLogout() {
    const logoutButton =
        document.getElementById(
            "logoutBtn"
        );


    if (!logoutButton) {
        return;
    }


    logoutButton.addEventListener(
        "click",
        async event => {

            event.preventDefault();


            try {

                await signOut(auth);


                window.location.href =
                    "login.html";

            } catch (error) {

                console.error(
                    "Logout failed:",
                    error
                );

            }

        }
    );
}