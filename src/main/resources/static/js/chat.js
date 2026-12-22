
// ==========================================
// INTELLICHAT - MAIN JAVASCRIPT
// ==========================================

// DOM ELEMENTS
const userInput = document.getElementById("userInput");
const messages = document.getElementById("messages");
const welcomeScreen = document.getElementById("welcomeScreen");
const sendButton = document.getElementById("sendButton");
const chatHistory = document.getElementById("chatHistory");

const fileInput = document.getElementById("fileInput");
const selectedFilesContainer = document.getElementById("selectedFiles");

// CHAT VARIABLES
let conversationId = crypto.randomUUID();
let isTyping = false;

let selectedFiles = [];

const MAX_FILES = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const allowedExtensions = [
    "pdf", "docx", "txt", "png", "jpg", "jpeg", "webp"
];

// LOAD SAVED CHATS
let chats = JSON.parse(localStorage.getItem("intelliChats")) || [];


// ==========================================
// SAVE ALL CHATS
// ==========================================

function saveChats() {
    localStorage.setItem("intelliChats", JSON.stringify(chats));
}


// ==========================================
// GET CURRENT CHAT
// ==========================================

function getCurrentChat() {
    return chats.find(chat => chat.id === conversationId);
}


// ==========================================
// CREATE NEW CHAT ENTRY
// ==========================================

function createChat() {

    const chat = {
        id: conversationId,
        title: "New Chat",
        messages: [],
        updatedAt: Date.now()
    };

    chats.unshift(chat);

    saveChats();
    renderChatHistory();

    return chat;
}


// ==========================================
// SAVE MESSAGE
// ==========================================

function saveMessage(text, sender) {

    let chat = getCurrentChat();

    if (!chat) {
        chat = createChat();
    }

    chat.messages.push({
        text: text,
        sender: sender
    });

    // First user message becomes chat title
    if (sender === "user" && chat.title === "New Chat") {

        chat.title = text.length > 30
            ? text.substring(0, 30) + "..."
            : text;
    }

    chat.updatedAt = Date.now();

    // Latest chat appears first
    chats.sort((a, b) => b.updatedAt - a.updatedAt);

    saveChats();
    renderChatHistory();
}


// ==========================================
// RENDER CHAT HISTORY
// ==========================================

function renderChatHistory() {

    if (!chatHistory) return;

    chatHistory.innerHTML = "";

    chats.forEach(chat => {

        const item = document.createElement("div");
        item.className = "history-item";

        if (chat.id === conversationId) {
            item.classList.add("active");
        }

        const title = document.createElement("span");
        title.className = "history-title";
        title.textContent = chat.title;

        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-chat";
        deleteButton.textContent = "×";
        deleteButton.title = "Delete chat";

        deleteButton.addEventListener("click", function(event) {

            event.stopPropagation();
            deleteChat(chat.id);

        });

        item.appendChild(title);
        item.appendChild(deleteButton);

        item.addEventListener("click", function() {
            openChat(chat.id);
        });

        chatHistory.appendChild(item);

    });
}


// ==========================================
// SEND MESSAGE WITH OR WITHOUT FILES
// ==========================================

async function sendMessage() {

    const message = userInput.value.trim();

    if (isTyping) return;

    // Don't send an empty message without files
    if (!message && selectedFiles.length === 0) return;

    // Preserve files before clearing preview
    const filesToSend = [...selectedFiles];

    const attachmentNames = filesToSend.map(file => file.name);

    const displayMessage = [
        message,
        ...attachmentNames.map(name => "📎 " + name)
    ].filter(Boolean).join("\n");

    welcomeScreen.style.display = "none";

    // Show user message
    addMessage(displayMessage, "user");
    saveMessage(displayMessage, "user");

    // Clear input and attachment preview
    userInput.value = "";
    userInput.style.height = "auto";

    clearSelectedFiles();

    isTyping = true;
    sendButton.disabled = true;

    // Loading indicator
    const loading = document.createElement("div");

    loading.className = "typing";
    loading.textContent = "✦ IntelliChat is thinking...";

    messages.appendChild(loading);

    scrollToBottom();

    try {

        let response;

        // ==================================
        // FILE UPLOAD REQUEST
        // ==================================

        if (filesToSend.length > 0) {

            const formData = new FormData();

            formData.append("message", message);
            formData.append("conversationId", conversationId);

            filesToSend.forEach(file => {
                formData.append("files", file);
            });

            response = await fetch("/api/chat/upload", {

                method: "POST",
                body: formData

            });

        }

            // ==================================
            // NORMAL TEXT REQUEST
        // ==================================

        else {

            response = await fetch("/api/chat", {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    message: message,
                    conversationId: conversationId
                })

            });

        }

        // ==================================
        // HANDLE SERVER RESPONSE
        // ==================================

        if (!response.ok) {

            const errorText = await response.text();

            throw new Error(
                errorText || "Server error: " + response.status
            );

        }

        const data = await response.json();

        if (typeof data.reply !== "string") {
            throw new Error("Invalid response received from server.");
        }

        loading.remove();

        // Show AI response
        await typeMessage(data.reply, "bot");

        saveMessage(data.reply, "bot");

    }

    catch (error) {

        loading.remove();

        addMessage(
            "Sorry! " + error.message,
            "bot"
        );

        console.error("Chat error:", error);

    }

    finally {

        isTyping = false;

        sendButton.disabled = false;

        userInput.focus();

        scrollToBottom();

    }

}


// ==========================================
// MARKDOWN RENDERING
// ==========================================

function renderMarkdown(content) {

    const rawHTML = marked.parse(content || "", {

        gfm: true,
        breaks: true

    });

    const safeHTML = DOMPurify.sanitize(rawHTML);

    return safeHTML;

}


// ==========================================
// CODE BLOCK COPY BUTTONS
// ==========================================

function addCodeCopyButtons(container) {

    const codeBlocks = container.querySelectorAll("pre");

    codeBlocks.forEach(pre => {

        if (pre.querySelector(".code-copy-btn")) return;

        const code = pre.querySelector("code");

        if (!code) return;

        // Highlight code
        if (window.hljs) {
            hljs.highlightElement(code);
        }

        const button = document.createElement("button");

        button.className = "code-copy-btn";
        button.textContent = "Copy";

        button.addEventListener("click", async function() {

            try {

                await navigator.clipboard.writeText(code.textContent);

                button.textContent = "Copied!";

                setTimeout(() => {
                    button.textContent = "Copy";
                }, 1500);

            }

            catch (error) {

                console.error("Copy failed:", error);

                button.textContent = "Copy failed";

            }

        });

        pre.appendChild(button);

    });

}


// ==========================================
// ADD MESSAGE TO CHAT
// ==========================================

function addMessage(text, type) {

    const messageDiv = document.createElement("div");

    messageDiv.className = "message " + type;

    // AI avatar
    if (type === "bot") {

        const avatar = document.createElement("div");

        avatar.className = "message-avatar";
        avatar.textContent = "AI";

        messageDiv.appendChild(avatar);

    }

    const content = document.createElement("div");

    content.className = "message-content";

    if (type === "bot") {

        content.innerHTML = renderMarkdown(text);

        addCodeCopyButtons(content);

    }

    else {

        content.textContent = text || "";

    }

    messageDiv.appendChild(content);

    messages.appendChild(messageDiv);

    scrollToBottom();

}


// ==========================================
// AI TYPING ANIMATION
// ==========================================

async function typeMessage(text, type) {

    const messageDiv = document.createElement("div");

    messageDiv.className = "message " + type;

    const avatar = document.createElement("div");

    avatar.className = "message-avatar";
    avatar.textContent = "AI";

    messageDiv.appendChild(avatar);

    const content = document.createElement("div");

    content.className = "message-content";

    messageDiv.appendChild(content);

    messages.appendChild(messageDiv);

    const words = (text || "").match(/\S+|\s+/g) || [];

    let rawText = "";

    for (const word of words) {

        rawText += word;

        content.textContent = rawText;

        scrollToBottom();

        if (word.trim().length > 0) {

            await new Promise(resolve =>
                setTimeout(resolve, 45)
            );

        }

    }

    // Render final Markdown
    content.innerHTML = renderMarkdown(rawText);

    addCodeCopyButtons(content);

    scrollToBottom();

}


// ==========================================
// OPEN OLD CHAT
// ==========================================

function openChat(id) {

    if (isTyping) return;

    const chat = chats.find(item => item.id === id);

    if (!chat) return;

    conversationId = chat.id;

    messages.innerHTML = "";

    userInput.value = "";

    clearSelectedFiles();

    userInput.style.height = "auto";

    welcomeScreen.style.display = "none";

    chat.messages.forEach(message => {

        addMessage(
            message.text,
            message.sender === "user" ? "user" : "bot"
        );

    });

    renderChatHistory();

    scrollToBottom();

    userInput.focus();

}


// ==========================================
// DELETE CHAT
// ==========================================

function deleteChat(id) {

    chats = chats.filter(chat => chat.id !== id);

    if (conversationId === id) {
        newChat();
    }

    saveChats();

    renderChatHistory();

}


// ==========================================
// CREATE NEW CHAT
// ==========================================

function newChat() {

    if (isTyping) return;

    messages.innerHTML = "";

    userInput.value = "";

    clearSelectedFiles();

    userInput.style.height = "auto";

    conversationId = crypto.randomUUID();

    welcomeScreen.style.display = "block";

    renderChatHistory();

    userInput.focus();

}


// ==========================================
// ENTER KEY TO SEND MESSAGE
// ==========================================

userInput.addEventListener("keydown", function(event) {

    if (event.key === "Enter" && !event.shiftKey) {

        event.preventDefault();

        sendMessage();

    }

});


// ==========================================
// AUTO RESIZE TEXTAREA
// ==========================================

userInput.addEventListener("input", function() {

    this.style.height = "auto";

    this.style.height =
        Math.min(this.scrollHeight, 150) + "px";

});


// ==========================================
// SUGGESTIONS
// ==========================================

function useSuggestion(text) {

    if (isTyping) return;

    userInput.value = text;

    sendMessage();

}


// ==========================================
// SCROLL TO BOTTOM
// ==========================================

function scrollToBottom() {

    const chatArea = document.getElementById("chatArea");

    if (!chatArea) return;

    chatArea.scrollTop = chatArea.scrollHeight;

}


// ==========================================
// FILE SELECTION
// ==========================================

fileInput.addEventListener("change", function() {

    const newFiles = Array.from(this.files);

    for (const file of newFiles) {

        const extension = file.name
            .split(".")
            .pop()
            .toLowerCase();

        // Check file extension
        if (!allowedExtensions.includes(extension)) {

            alert("Unsupported file: " + file.name);

            continue;

        }

        // Check file size
        if (file.size > MAX_FILE_SIZE) {

            alert(file.name + " is larger than 10 MB.");

            continue;

        }

        // Maximum 5 files
        if (selectedFiles.length >= MAX_FILES) {

            alert("Maximum 5 files allowed.");

            break;

        }

        // Prevent duplicate files
        const alreadySelected = selectedFiles.some(
            existing =>
                existing.name === file.name &&
                existing.size === file.size
        );

        if (!alreadySelected) {

            selectedFiles.push(file);

        }

    }

    this.value = "";

    renderSelectedFiles();

});


// ==========================================
// SHOW SELECTED FILES
// ==========================================

function renderSelectedFiles() {

    selectedFilesContainer.innerHTML = "";

    selectedFiles.forEach((file, index) => {

        const preview = document.createElement("div");

        preview.className = "file-preview";

        const name = document.createElement("span");

        name.className = "file-preview-name";

        name.textContent = "📎 " + file.name;

        name.title = file.name;

        const removeButton = document.createElement("button");

        removeButton.className = "remove-file";

        removeButton.type = "button";

        removeButton.textContent = "×";

        removeButton.title = "Remove file";

        removeButton.addEventListener("click", function() {

            selectedFiles.splice(index, 1);

            renderSelectedFiles();

        });

        preview.appendChild(name);

        preview.appendChild(removeButton);

        selectedFilesContainer.appendChild(preview);

    });

}


// ==========================================
// CLEAR SELECTED FILES
// ==========================================

function clearSelectedFiles() {

    selectedFiles = [];

    fileInput.value = "";

    renderSelectedFiles();

}


// ==========================================
// INITIALIZE CHAT
// ==========================================

renderChatHistory();
