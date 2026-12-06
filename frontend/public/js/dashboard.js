import { auth, db } from "./firebaseConfig.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

import {
    doc,
    getDoc,
    collection,
    query,
    where,
    getDocs
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";


let currentUser = null;
let userOrgId = null;
let allTickets = [];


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
        ["critical", "high", "medium", "low"]
            .includes(priority)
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


function getStatusClass(status) {
    if (status === "in_progress") {
        return "progress";
    }

    if (status === "closed") {
        return "closed";
    }

    return "open";
}


function getWebsiteTickets() {
    try {
        const tickets = JSON.parse(
            localStorage.getItem("synapticTickets") || "[]"
        );

        return Array.isArray(tickets) ? tickets : [];
    } catch (error) {
        console.error("Could not read website tickets:", error);
        return [];
    }
}


function getCreatedDate(ticket) {
    if (!ticket.created_at) {
        return null;
    }

    const date = new Date(ticket.created_at);

    return Number.isNaN(date.getTime()) ? null : date;
}


function timeAgo(date) {
    if (!date) {
        return "Just now";
    }

    const seconds = Math.max(
        0,
        Math.floor((Date.now() - date.getTime()) / 1000)
    );

    if (seconds < 60) {
        return "Just now";
    }

    const minutes = Math.floor(seconds / 60);

    if (minutes < 60) {
        return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
    }

    const hours = Math.floor(minutes / 60);

    if (hours < 24) {
        return `${hours} hour${hours === 1 ? "" : "s"} ago`;
    }

    const days = Math.floor(hours / 24);

    return `${days} day${days === 1 ? "" : "s"} ago`;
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
            userOrgId = profileSnapshot.data().org_id || null;
        }
    } catch (error) {
        console.error("Could not load profile:", error);
    }

    await loadEmployeeCount();

    setupFilters();
    setupSearch();
    setupLogout();
    setupTicketUpdates();

    loadWebsiteTickets();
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
   EMPLOYEE COUNT
========================================================= */

async function loadEmployeeCount() {
    const userCount = document.getElementById("userCount");

    if (!userCount) {
        return;
    }

    if (!userOrgId) {
        userCount.textContent = "0";
        return;
    }

    try {
        const employeeQuery = query(
            collection(db, "profiles"),
            where("org_id", "==", userOrgId)
        );

        const employeeSnapshot = await getDocs(employeeQuery);

        userCount.textContent = employeeSnapshot.size;
    } catch (error) {
        console.error("Could not load employees:", error);
        userCount.textContent = "0";
    }
}


/* =========================================================
   LOAD WEBSITE TICKETS
========================================================= */

function loadWebsiteTickets() {
    const storedTickets = getWebsiteTickets();

    /*
    Show only tickets for the current organization.

    If an older local ticket has no org_id, it is also shown
    so your existing demo data is not accidentally lost.
    */

    allTickets = storedTickets.filter(ticket => {
        if (!userOrgId) {
            return true;
        }

        return !ticket.org_id || ticket.org_id === userOrgId;
    });

    /*
    Newest tickets first.
    */

    allTickets.sort((a, b) => {
        const aTime = getCreatedDate(a)?.getTime() || 0;
        const bTime = getCreatedDate(b)?.getTime() || 0;

        return bTime - aTime;
    });

    updateDashboardStats();
    populateCategoryFilter();
    applyFilters();
    renderActivityTimeline();
    renderAIInsights();
}


/* =========================================================
   STATS
========================================================= */

function updateDashboardStats() {
    let openCount = 0;
    let pendingCount = 0;
    let resolvedCount = 0;

    allTickets.forEach(ticket => {
        const status = normalizeStatus(ticket.status);

        if (status === "open") {
            openCount++;
        } else if (status === "in_progress") {
            pendingCount++;
        } else {
            resolvedCount++;
        }
    });

    const ticketCount = document.getElementById("ticketCount");
    const docCount = document.getElementById("docCount");
    const knowledgeScore = document.getElementById("knowledgeScore");

    if (ticketCount) {
        ticketCount.textContent = openCount;
    }

    if (docCount) {
        docCount.textContent = resolvedCount;
    }

    if (knowledgeScore) {
        knowledgeScore.textContent = pendingCount;
    }
}


/* =========================================================
   RENDER TABLE
========================================================= */

function renderTickets(tickets) {
    const tableBody = document.getElementById(
        "dashboardTicketsBody"
    );

    if (!tableBody) {
        return;
    }

    if (!tickets.length) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="6" class="empty-tickets">
                    No support tickets yet.
                    RAG escalated requests will appear here automatically.
                </td>
            </tr>
        `;

        return;
    }

    tableBody.innerHTML = tickets.map(ticket => {
        const status = normalizeStatus(ticket.status);
        const priority = normalizePriority(ticket.priority);

        const employeeEmail =
            ticket.created_by_email ||
            ticket.employee ||
            "Unknown User";

        const employeeName =
            ticket.created_by_name ||
            employeeEmail.split("@")[0];

        const employeeRole =
            ticket.employee_role ||
            "Employee";

        const category =
            ticket.category ||
            "Knowledge Gap";

        return `
            <tr>
                <td>
                    ${escapeHTML(ticket.id || "ST-TICKET")}
                </td>

                <td>
                    <div class="employee">

                        <div class="employee-avatar">
                            ${escapeHTML(
                                employeeEmail.charAt(0).toUpperCase()
                            )}
                        </div>

                        <div>
                            ${escapeHTML(employeeName)}

                            <div class="employee-role">
                                ${escapeHTML(employeeRole)}
                            </div>
                        </div>

                    </div>
                </td>

                <td>
                    ${escapeHTML(category)}
                </td>

                <td>
                    <span class="badge ${priority}">
                        ${escapeHTML(priority.toUpperCase())}
                    </span>
                </td>

                <td class="${getStatusClass(status)}">
                    ${formatStatus(status)}
                </td>

                <td>
                    <button
                        class="ticket-action-btn"
                        data-ticket-id="${escapeHTML(ticket.id)}"
                        title="View ticket"
                    >
                        ◉
                    </button>
                </td>
            </tr>
        `;
    }).join("");

    document
        .querySelectorAll(".ticket-action-btn")
        .forEach(button => {
            button.addEventListener("click", () => {
                const ticketId = button.dataset.ticketId;

                window.location.href =
                    "tickets.html?ticket=" +
                    encodeURIComponent(ticketId);
            });
        });
}


/* =========================================================
   FILTERS
========================================================= */

function setupFilters() {
    [
        "categoryFilter",
        "priorityFilter",
        "statusFilter"
    ].forEach(id => {
        const element = document.getElementById(id);

        if (element) {
            element.addEventListener(
                "change",
                applyFilters
            );
        }
    });
}


function setupSearch() {
    const searchInput = document.getElementById(
        "dashboardSearch"
    );

    if (searchInput) {
        searchInput.addEventListener(
            "input",
            applyFilters
        );
    }
}


function applyFilters() {
    const category =
        document.getElementById("categoryFilter")?.value ||
        "all";

    const priority =
        document.getElementById("priorityFilter")?.value ||
        "all";

    const status =
        document.getElementById("statusFilter")?.value ||
        "all";

    const search =
        document.getElementById("dashboardSearch")
            ?.value
            .toLowerCase()
            .trim() || "";

    const filteredTickets = allTickets.filter(ticket => {
        const ticketCategory =
            ticket.category ||
            "Knowledge Gap";

        const ticketPriority =
            normalizePriority(ticket.priority);

        const ticketStatus =
            normalizeStatus(ticket.status);

        const searchableText = [
            ticket.id,
            ticket.title,
            ticket.question,
            ticket.created_by_email,
            ticket.employee,
            ticketCategory,
            ticket.rag_answer
        ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

        return (
            (category === "all" ||
                ticketCategory === category) &&

            (priority === "all" ||
                ticketPriority === priority) &&

            (status === "all" ||
                ticketStatus === status) &&

            (!search ||
                searchableText.includes(search))
        );
    });

    renderTickets(filteredTickets);
}


/* =========================================================
   CATEGORY FILTER
========================================================= */

function populateCategoryFilter() {
    const categoryFilter = document.getElementById(
        "categoryFilter"
    );

    if (!categoryFilter) {
        return;
    }

    const selectedValue = categoryFilter.value;

    const categories = [
        ...new Set(
            allTickets.map(ticket =>
                ticket.category || "Knowledge Gap"
            )
        )
    ];

    categoryFilter.innerHTML = `
        <option value="all">
            Category: All
        </option>

        ${categories.map(category => `
            <option value="${escapeHTML(category)}">
                ${escapeHTML(category)}
            </option>
        `).join("")}
    `;

    if (categories.includes(selectedValue)) {
        categoryFilter.value = selectedValue;
    }
}


/* =========================================================
   ACTIVITY TIMELINE
========================================================= */

function renderActivityTimeline() {
    const activityList = document.getElementById(
        "activityList"
    );

    if (!activityList) {
        return;
    }

    const recentTickets = allTickets.slice(0, 5);

    if (!recentTickets.length) {
        activityList.innerHTML = `
            <div class="timeline-item">
                <div class="timeline-title">
                    No recent ticket activity.
                </div>
            </div>
        `;

        return;
    }

    activityList.innerHTML = recentTickets.map(ticket => `
        <div class="timeline-item">

            <div class="timeline-title">
                ${escapeHTML(ticket.id)} created:
                ${escapeHTML(ticket.title || "Support Request")}
            </div>

            <div class="timeline-time">
                ${timeAgo(getCreatedDate(ticket))}
            </div>

        </div>
    `).join("");
}


/* =========================================================
   AI INSIGHTS
========================================================= */

function renderAIInsights() {
    const insightTitle = document.querySelector(
        ".insight-title"
    );

    const insightText = document.querySelector(
        ".insight-text"
    );

    if (!insightTitle || !insightText) {
        return;
    }

    if (!allTickets.length) {
        insightTitle.textContent =
            "No ticket insights yet";

        insightText.textContent =
            "Synaptic insights will appear when RAG escalates unresolved employee requests.";

        return;
    }

    const openCount = allTickets.filter(ticket =>
        normalizeStatus(ticket.status) === "open"
    ).length;

    if (openCount >= 5) {
        insightTitle.textContent =
            "Knowledge Gap Activity Detected";

        insightText.textContent =
            `${openCount} unresolved knowledge requests are currently open. Review repeated questions and improve the organizational knowledge base.`;
    } else {
        insightTitle.textContent =
            "RAG Escalation Activity";

        insightText.textContent =
            `${allTickets.length} support request${allTickets.length === 1 ? "" : "s"} recorded from unresolved organizational questions.`;
    }
}


/* =========================================================
   LIVE UPDATES
========================================================= */

function setupTicketUpdates() {
    /*
    Fires when localStorage changes in another browser tab.
    */

    window.addEventListener("storage", event => {
        if (event.key === "synapticTickets") {
            loadWebsiteTickets();
        }
    });


    /*
    Fires if a ticket is created on the same page/window.
    */

    window.addEventListener(
        "synapticTicketsUpdated",
        loadWebsiteTickets
    );


    /*
    Reload whenever user returns to Dashboard.
    */

    window.addEventListener("focus", loadWebsiteTickets);

    window.addEventListener("pageshow", loadWebsiteTickets);
}


/* =========================================================
   LOGOUT
========================================================= */

function setupLogout() {
    const logoutButton = document.getElementById(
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