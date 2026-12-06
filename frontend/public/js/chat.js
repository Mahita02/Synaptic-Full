import { auth, db } from './firebaseConfig.js';

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

import {
    doc,
    getDoc,
    collection,
    addDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";


/* =========================================================
   CONFIGURATION
========================================================= */


/*
Replace this with your actual RAG backend endpoint.

Example:

const RAG_API_URL = "http://127.0.0.1:8000/ask";

or

const RAG_API_URL =
    "https://your-backend-domain.com/ask";
*/

const RAG_API_URL = "YOUR_RAG_API_ENDPOINT";


let userOrgId = null;

let currentUser = null;

let isSendingMessage = false;



/* =========================================================
   SAFE HTML
========================================================= */


function escapeHTML(value) {

    return String(value ?? "")

        .replaceAll("&", "&amp;")

        .replaceAll("<", "&lt;")

        .replaceAll(">", "&gt;")

        .replaceAll('"', "&quot;")

        .replaceAll("'", "&#039;");
}



/* =========================================================
   AUTHENTICATION
========================================================= */


onAuthStateChanged(auth, async (user) => {


    if (!user) {

        window.location.href =
            "login.html";

        return;
    }


    currentUser = user;


    setUserProfile(user);


    /*
    Fetch organization ID.
    */

    try {


        const profileReference =
            doc(
                db,
                "profiles",
                user.uid
            );


        const profileSnapshot =
            await getDoc(
                profileReference
            );


        if (profileSnapshot.exists()) {

            userOrgId =
                profileSnapshot
                    .data()
                    .org_id;

        }

        else {

            console.warn(
                "No profile document found."
            );

        }


    }

    catch (error) {

        console.error(
            "Failed loading user profile:",
            error
        );

    }



    setupChatEvents();


    setupLogout();


    loadQuestionFromURL();


});



/* =========================================================
   USER PROFILE
========================================================= */


function setUserProfile(user) {


    const email =
        user.email ||
        "Synaptic User";


    const initial =
        email
            .charAt(0)
            .toUpperCase();



    [

        "userEmail",

        "sidebarUserEmail",

        "topbarUserEmail"

    ]

    .forEach(id => {


        const element =
            document.getElementById(id);


        if (element) {

            element.textContent =
                email;

        }


    });



    [

        "userInitial",

        "sidebarAvatar",

        "topbarAvatar"

    ]

    .forEach(id => {


        const element =
            document.getElementById(id);


        if (element) {

            element.textContent =
                initial;

        }


    });


}



/* =========================================================
   CHAT EVENT LISTENERS
========================================================= */


function setupChatEvents() {


    const sendButton =
        document.getElementById(
            "sendBtn"
        );


    const chatInput =
        document.getElementById(
            "chatInput"
        );


    if (sendButton) {

        sendButton.addEventListener(
            "click",
            handleSendMessage
        );

    }


    if (chatInput) {


        chatInput.addEventListener(

            "keydown",

            event => {


                if (

                    event.key === "Enter" &&

                    !event.shiftKey

                ) {


                    event.preventDefault();


                    handleSendMessage();

                }


            }

        );


    }


}



/* =========================================================
   HANDLE MESSAGE
========================================================= */


async function handleSendMessage() {


    if (isSendingMessage) {
        return;
    }


    const inputField =
        document.getElementById(
            "chatInput"
        );


    const chatMessages =
        document.getElementById(
            "chatMessages"
        );


    if (
        !inputField ||
        !chatMessages
    ) {

        console.error(
            "Chat UI elements missing."
        );

        return;
    }


    const queryText =
        inputField
            .value
            .trim();


    if (!queryText) {
        return;
    }



    /*
    Store selected PDF context.
    */


    const contextFile =
        window.selectedContextFile ||
        null;


    const contextFileName =
        contextFile
            ? contextFile.name
            : null;



    /*
    Render user message.
    */


    appendUserMessage(
        queryText
    );


    inputField.value = "";


    isSendingMessage = true;


    setSendingState(true);



    /*
    Save chat history.
    Firestore is still used only for your
    existing chat history.
    */


    saveChatHistory(

        queryText,

        contextFileName

    );



    /*
    Add thinking indicator.
    */


    const thinkingElement =
        appendThinkingMessage();



    try {


        /*
        CALL RAG BACKEND
        */


        const ragResponse =
            await askRAGBackend({

                question:
                    queryText,

                org_id:
                    userOrgId,

                user_id:
                    currentUser
                        ? currentUser.uid
                        : null,

                context_file:
                    contextFileName

            });



        /*
        Remove thinking bubble.
        */


        if (thinkingElement) {

            thinkingElement.remove();

        }



        /*
        DISPLAY ANSWER
        */


        appendBotMessage(

            ragResponse.answer ||

            "I couldn't generate an answer."

        );



        /*
        DISPLAY SOURCES
        */


        if (

            Array.isArray(
                ragResponse.sources
            ) &&

            ragResponse.sources.length

        ) {


            appendSources(

                ragResponse.sources

            );


        }



        /*
        AUTOMATIC WEBSITE TICKET
        */


        if (

            ragResponse.ticket_required ===
            true

        ) {


            const createdTicket =
                createWebsiteTicket(

                    queryText,

                    ragResponse

                );



            /*
            Tell user ticket was created.
            */


            if (createdTicket) {


                appendTicketCreatedMessage(

                    createdTicket

                );


            }


        }


    }

    catch (error) {


        console.error(

            "RAG request failed:",

            error

        );


        if (thinkingElement) {

            thinkingElement.remove();

        }


        appendBotMessage(

            "I couldn't connect to the Synaptic AI service. Please try again."

        );


    }

    finally {


        isSendingMessage = false;


        setSendingState(false);


    }


}



/* =========================================================
   CALL RAG API
========================================================= */


async function askRAGBackend(payload) {


    if (

        !RAG_API_URL ||

        RAG_API_URL ===
        "YOUR_RAG_API_ENDPOINT"

    ) {


        /*
        TEMPORARY DEMO RESPONSE.

        Delete this section after connecting
        your actual RAG API.
        */


        console.warn(

            "RAG API endpoint not configured. Using demo response."

        );


        await new Promise(

            resolve =>
                setTimeout(resolve, 700)

        );


        return {


            answer:

                "I couldn't find enough information in the company knowledge base to answer this request.",


            sources: [],


            ticket_required: true


        };


    }



    const response =
        await fetch(

            RAG_API_URL,

            {

                method:
                    "POST",


                headers: {

                    "Content-Type":
                        "application/json"

                },


                body:
                    JSON.stringify(
                        payload
                    )

            }

        );



    if (!response.ok) {


        throw new Error(

            `RAG API returned ${response.status}`

        );


    }



    const data =
        await response.json();



    return normalizeRAGResponse(
        data
    );


}



/* =========================================================
   NORMALIZE RAG RESPONSE
========================================================= */


function normalizeRAGResponse(data) {


    /*
    Handles normal JSON:

    {
        answer: "...",
        sources: [],
        ticket_required: true
    }


    Also handles API returning JSON
    as a string.
    */


    let parsedData =
        data;



    if (

        typeof parsedData ===
        "string"

    ) {


        try {


            parsedData =
                JSON.parse(
                    parsedData
                );


        }

        catch (error) {


            console.error(

                "RAG returned invalid JSON:",

                parsedData

            );


            throw new Error(

                "Invalid RAG response."

            );


        }


    }



    return {


        answer:

            typeof parsedData.answer ===
            "string"

                ? parsedData.answer

                : "",



        sources:

            Array.isArray(
                parsedData.sources
            )

                ? parsedData.sources

                : [],



        ticket_required:

            parsedData.ticket_required ===
            true


    };


}



/* =========================================================
   WEBSITE TICKET CREATION
========================================================= */


function createWebsiteTicket(

    userQuestion,

    ragResponse

) {


    /*
    Only create tickets when RAG explicitly says true.
    */


    if (

        ragResponse.ticket_required !==
        true

    ) {

        return null;

    }



    let tickets =
        getWebsiteTickets();



    /*
    Normalize question for duplicate detection.
    */


    const normalizedQuestion =

        userQuestion

            .trim()

            .toLowerCase()

            .replace(/\s+/g, " ");



    /*
    Prevent duplicate OPEN tickets.

    Same organization +
    same employee +
    same question.
    */


    const duplicateTicket =
        tickets.find(ticket => {


            const existingQuestion =

                String(
                    ticket.question || ""
                )

                .trim()

                .toLowerCase()

                .replace(/\s+/g, " ");



            return (

                existingQuestion ===
                    normalizedQuestion

                &&

                ticket.status !==
                    "closed"

                &&

                ticket.org_id ===
                    userOrgId

                &&

                ticket.created_by_uid ===
                    currentUser?.uid

            );


        });



    if (duplicateTicket) {


        console.log(

            "Existing website ticket found:",

            duplicateTicket.id

        );


        return null;

    }



    /*
    Generate website ticket ID.
    */


    const ticketId =

        "ST-" +

        Date.now()

            .toString()

            .slice(-6);



    /*
    CREATE TICKET OBJECT
    */


    const newTicket = {


        id:
            ticketId,


        title:

            userQuestion.length > 80

                ? userQuestion
                    .substring(0, 80) +
                    "..."

                : userQuestion,


        question:
            userQuestion,


        rag_answer:
            ragResponse.answer ||
            "",


        sources:

            Array.isArray(
                ragResponse.sources
            )

                ? ragResponse.sources

                : [],


        ticket_required:
            true,


        org_id:
            userOrgId,


        created_by_uid:

            currentUser
                ? currentUser.uid
                : null,


        created_by_email:

            currentUser
                ? currentUser.email
                : "Unknown User",


        employee:

            currentUser
                ? currentUser.email
                : "Unknown User",


        category:
            "Knowledge Gap",


        priority:
            "medium",


        status:
            "open",


        source:
            "RAG Auto Escalation",


        created_at:
            new Date()
                .toISOString(),


        updated_at:
            new Date()
                .toISOString()


    };



    /*
    Save ticket into website localStorage.
    */


    tickets.unshift(
        newTicket
    );


    localStorage.setItem(

        "synapticTickets",

        JSON.stringify(
            tickets
        )

    );



    /*
    Dispatch custom event.

    Useful if Dashboard/Ticket components
    exist on the same browser page.
    */


    window.dispatchEvent(

        new CustomEvent(

            "synapticTicketsUpdated",

            {

                detail: {

                    ticket:
                        newTicket

                }

            }

        )

    );



    console.log(

        "Website ticket created:",

        newTicket

    );


    return newTicket;


}



/* =========================================================
   GET WEBSITE TICKETS
========================================================= */


function getWebsiteTickets() {


    try {


        const storedTickets =

            JSON.parse(

                localStorage.getItem(

                    "synapticTickets"

                ) || "[]"

            );



        return Array.isArray(
            storedTickets
        )

            ? storedTickets

            : [];


    }

    catch (error) {


        console.error(

            "Failed reading website tickets:",

            error

        );


        return [];


    }


}



/* =========================================================
   SAVE CHAT HISTORY
========================================================= */


async function saveChatHistory(

    queryText,

    contextFileName

) {


    try {


        await addDoc(

            collection(
                db,
                "chat_history"
            ),

            {


                query:
                    queryText,


                org_id:
                    userOrgId,


                context_file:
                    contextFileName,


                created_at:
                    serverTimestamp()


            }

        );


    }

    catch (error) {


        console.error(

            "Error archiving query logs:",

            error

        );


    }


}



/* =========================================================
   UI - USER MESSAGE
========================================================= */


function appendUserMessage(message) {


    const chatMessages =
        document.getElementById(
            "chatMessages"
        );


    const bubble =
        document.createElement(
            "div"
        );


    bubble.className =
        "bubble user";


    bubble.textContent =
        message;


    chatMessages.appendChild(
        bubble
    );


    scrollChatToBottom();


}



/* =========================================================
   UI - BOT MESSAGE
========================================================= */


function appendBotMessage(message) {


    const chatMessages =
        document.getElementById(
            "chatMessages"
        );


    const bubble =
        document.createElement(
            "div"
        );


    bubble.className =
        "bubble bot";


    bubble.textContent =
        message;


    chatMessages.appendChild(
        bubble
    );


    scrollChatToBottom();


}



/* =========================================================
   UI - SOURCES
========================================================= */


function appendSources(sources) {


    const chatMessages =
        document.getElementById(
            "chatMessages"
        );


    const sourceContainer =
        document.createElement(
            "div"
        );


    sourceContainer.className =
        "bubble bot";


    const title =
        document.createElement(
            "strong"
        );


    title.textContent =
        "Sources Used";


    sourceContainer.appendChild(
        title
    );



    const sourceList =
        document.createElement(
            "div"
        );


    sourceList.style.marginTop =
        "8px";



    sources.forEach(source => {


        const sourceItem =
            document.createElement(
                "div"
            );


        sourceItem.style.marginTop =
            "4px";


        sourceItem.textContent =
            "• " + source;


        sourceList.appendChild(
            sourceItem
        );


    });



    sourceContainer.appendChild(
        sourceList
    );


    chatMessages.appendChild(
        sourceContainer
    );


    scrollChatToBottom();


}



/* =========================================================
   UI - THINKING
========================================================= */


function appendThinkingMessage() {


    const chatMessages =
        document.getElementById(
            "chatMessages"
        );


    const thinking =
        document.createElement(
            "div"
        );


    thinking.className =
        "bubble bot";


    thinking.textContent =
        "Synaptic is thinking...";


    chatMessages.appendChild(
        thinking
    );


    scrollChatToBottom();


    return thinking;


}



/* =========================================================
   UI - TICKET CREATED MESSAGE
========================================================= */


function appendTicketCreatedMessage(ticket) {


    const chatMessages =
        document.getElementById(
            "chatMessages"
        );


    const bubble =
        document.createElement(
            "div"
        );


    bubble.className =
        "bubble bot";


    bubble.innerHTML = `

        <strong>
            Support ticket created
        </strong>

        <br><br>

        I couldn't fully resolve this request
        from the available organizational knowledge.

        <br><br>

        Ticket ID:
        <strong>
            ${escapeHTML(ticket.id)}
        </strong>

        <br>

        Status:
        <strong>
            OPEN
        </strong>

        <br><br>

        <a
            href="tickets.html"
            style="
                color:#38bdf8;
                text-decoration:none;
                font-weight:600;
            "
        >
            View Support Requests →
        </a>

    `;


    chatMessages.appendChild(
        bubble
    );


    scrollChatToBottom();


}



/* =========================================================
   BUTTON STATE
========================================================= */


function setSendingState(isSending) {


    const sendButton =
        document.getElementById(
            "sendBtn"
        );


    if (!sendButton) {
        return;
    }


    sendButton.disabled =
        isSending;


    sendButton.style.opacity =
        isSending
            ? "0.6"
            : "1";


    sendButton.style.cursor =
        isSending
            ? "not-allowed"
            : "pointer";


}



/* =========================================================
   SCROLL CHAT
========================================================= */


function scrollChatToBottom() {


    const chatMessages =
        document.getElementById(
            "chatMessages"
        );


    if (chatMessages) {


        chatMessages.scrollTop =
            chatMessages.scrollHeight;


    }


}



/* =========================================================
   QUESTION FROM KNOWLEDGE PAGE
========================================================= */


function loadQuestionFromURL() {


    const params =
        new URLSearchParams(
            window.location.search
        );


    const question =
        params.get(
            "question"
        );


    if (!question) {
        return;
    }


    const input =
        document.getElementById(
            "chatInput"
        );


    if (input) {


        input.value =
            question;


        input.focus();


    }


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


                await signOut(
                    auth
                );


                window.location.href =
                    "login.html";


            }

            catch (error) {


                console.error(

                    "Logout failed:",

                    error

                );


            }


        }

    );


}