// content.js - Version 9.1 | The Royal Interaction Layer with State

// --- Global State ---
let enhancerPopup = null;
let currentTarget = null;
let hideTimeout = null;
let originalText = '';
let aiGeneratedText = '';
let isAiTextActive = false; // True only when the AI text is pristine and in the input
let isRequestInProgress = false; // Prevents multiple API calls
let showEnhancerDot = true; // Default to true
let observer = null; // To hold the MutationObserver instance

// --- Helper Functions ---
const getText = (element) => element.isContentEditable ? element.innerText : element.value;
const setText = (element, text) => {
    if (element.isContentEditable) { element.innerText = text; }
    else { element.value = text; }
    element.dispatchEvent(new Event('input', { bubbles: true }));
};

// --- Popup Creation & Management ---
function createPopup() {
    if (enhancerPopup) return;
    enhancerPopup = document.createElement('div');
    enhancerPopup.style.cssText = `
        position: fixed; bottom: 25px; right: 25px; width: 360px; max-height: 400px;
        background: rgba(20, 20, 22, 0.85); backdrop-filter: blur(20px) saturate(180%);
        -webkit-backdrop-filter: blur(20px) saturate(180%); border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 10px; color: #E1E3E8; z-index: 2147483647; opacity: 0;
        transform: translateY(20px) scale(0.98); transform-origin: bottom right;
        transition: all 300ms cubic-bezier(0.4, 0, 0.2, 1);
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4); overflow: hidden; display: none; 
        font-family: 'Red Hat Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    `;
    const shadowRoot = enhancerPopup.attachShadow({ mode: 'open' });
    shadowRoot.innerHTML = `
        <style>
            @import url('https://fonts.googleapis.com/css2?family=Red+Hat+Display:wght@400;500;700&display=swap');
            .container { display: flex; flex-direction: column; max-height: 400px; height: 100%; }
            .wrapper { font-family: 'Red Hat Display', sans-serif; overflow-y: auto; padding: 20px; flex-grow: 1; }
            .wrapper::-webkit-scrollbar { width: 4px; }
            .wrapper::-webkit-scrollbar-track { background: transparent; }
            .wrapper::-webkit-scrollbar-thumb { background: rgba(138, 138, 147, 0.3); border-radius: 4px; }
            .section { margin-bottom: 12px; }
            .label { font-size: 12px; font-weight: 700; color: #8C8C8C; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 1px; }
            .body { font-size: 15px; font-weight: 500; color: #EAEAEB; line-height: 1.6; word-wrap: break-word; white-space: pre-wrap; }
            .divider { height: 1px; background: rgba(255, 255, 255, 0.08); margin: 16px 0; }
            .body.error { color: #FF6B6B; font-weight: bold; }
            .footer { padding: 12px 20px; font-size: 12px; font-weight: 500; color: #8C8C8C; text-align: center; border-top: 1px solid rgba(255, 255, 255, 0.08); flex-shrink: 0; }
            .revert-link { color: #FFA500; text-decoration: underline; cursor: pointer; }
            details > summary { cursor: pointer; list-style: revert; }
            summary.label::-webkit-details-marker { color: #8C8C8C; }
        </style>
        <div class="container">
            <div class="wrapper">
                <div id="results-state">
                    <div class="section"><div class="label">ORIGINAL</div><div class="body" id="original-input"></div></div>
                    <div class="divider"></div>
                    <div class="section"><div class="label">ENHANCED PROMPT</div><div class="body" id="enhanced-prompt"></div></div>
                    <div class="divider" id="changes-divider"></div>
                    <details id="changes-container">
                        <summary class="label">IMPROVEMENTS</summary>
                        <div class="body" id="changes-made" style="font-size: 14px; color: #A0A0A8; margin-top: 10px;"></div>
                    </details>
                </div>
            </div>
            <div class="footer">Press Alt+Q to toggle, or <span id="revert-button" class="revert-link">click here</span> to revert</div>
        </div>
    `;
    shadowRoot.getElementById('revert-button').addEventListener('click', () => {
        if (currentTarget) {
            setText(currentTarget, originalText);
            isAiTextActive = false;
            hidePopup();
        }
    });
    document.body.appendChild(enhancerPopup);
}

function showPopup() {
    if (!enhancerPopup) createPopup();
    clearTimeout(hideTimeout);
    enhancerPopup.style.display = 'block';
    setTimeout(() => { enhancerPopup.style.opacity = '1'; enhancerPopup.style.transform = 'translateY(0) scale(1)'; }, 10);
}

function hidePopup() {
    if (!enhancerPopup) return;
    enhancerPopup.style.opacity = '0';
    enhancerPopup.style.transform = 'translateY(20px) scale(0.98)';
    hideTimeout = setTimeout(() => {
        if(enhancerPopup) enhancerPopup.style.display = 'none';
        currentTarget = null;
        isAiTextActive = false;
        isRequestInProgress = false; // Reset lock on hide
        originalText = '';
        aiGeneratedText = '';
    }, 300);
}

function updatePopupContent(data) {
    if (!enhancerPopup) return;
    const shadow = enhancerPopup.shadowRoot;
    shadow.querySelector('#original-input').innerText = data.original;
    const enhancedPromptEl = shadow.querySelector('#enhanced-prompt');
    const changesContainer = shadow.querySelector('#changes-container');
    const changesDivider = shadow.querySelector('#changes-divider');
    enhancedPromptEl.innerText = data.enhanced;
    enhancedPromptEl.classList.toggle('error', data.isError);
    if (data.reasoning && !data.isError) {
        shadow.querySelector('#changes-made').innerText = data.reasoning;
        changesContainer.style.display = 'block';
        changesDivider.style.display = 'block';
    } else {
        changesContainer.style.display = 'none';
        changesDivider.style.display = 'none';
    }
}

// --- Core Logic ---
function enhanceAndShow(target) {
    if (isRequestInProgress) return; // Prevent multiple simultaneous requests
    isRequestInProgress = true;

    currentTarget = target;
    originalText = getText(target).replace(/\/\/\s*$/, '').trim();
    if (!originalText) {
        isRequestInProgress = false;
        return;
    }

    showPopup();
    updatePopupContent({ original: originalText, enhanced: "Enhancing...", reasoning: null, isError: false });

    // Visual feedback for loading state on the dot
    const dot = target.parentElement.querySelector('.enhancer-dot');
    if (dot) dot.classList.add('loading');

    chrome.runtime.sendMessage({ action: "enhancePrompt", prompt: originalText }, (response) => {
        isRequestInProgress = false; // Release lock
        if (dot) dot.classList.remove('loading');
        if (!currentTarget) return; // Target might have been lost (e.g., user navigated away)

        if (response && response.enhancedPrompt) {
            aiGeneratedText = response.enhancedPrompt;
            isAiTextActive = true; // AI text is now active
            setText(currentTarget, aiGeneratedText);
            updatePopupContent({ original: originalText, enhanced: aiGeneratedText, reasoning: response.reasoning, isError: false });
        } else {
            const errorMsg = (response && response.error) ? response.error : "An unknown error occurred.";
            updatePopupContent({ original: originalText, enhanced: `Error: ${errorMsg}`, reasoning: null, isError: true });
            isAiTextActive = false; // Ensure this is false on error
        }
    });
}

// --- Dot Injection & Removal ---
function injectDot(inputElement) {
    // Check if the wrapper already exists to prevent re-injection
    if (inputElement.parentElement.classList.contains('enhancer-wrapper') || inputElement.hasAttribute('data-enhancer-injected')) {
        return;
    }
    const rect = inputElement.getBoundingClientRect();
    if (rect.height < 15 || rect.width < 30) return;

    inputElement.setAttribute('data-enhancer-injected', 'true');
    const wrapper = document.createElement('div');
    wrapper.className = 'enhancer-wrapper';
    wrapper.style.cssText = 'position: relative; display: inline-block; width: 100%;';
    
    const dot = document.createElement('span');
    dot.className = 'enhancer-dot';
    dot.title = "Enhance with AI";
    
    const style = document.createElement('style');
    style.textContent = `
        @keyframes pulse { 0% { transform: scale(0.9); } 70% { transform: scale(1.1); } 100% { transform: scale(0.9); } }
        .enhancer-dot {
            position: absolute; top: 50%; right: 10px; transform: translateY(-50%);
            width: 10px; height: 10px; background-color: #FFA500; border-radius: 50%;
            cursor: pointer; z-index: 999; opacity: 0.6; transition: all 0.2s ease;
        }
        .enhancer-dot:hover { opacity: 1; }
        .enhancer-dot.loading { animation: pulse 1.5s infinite ease-in-out; cursor: wait; }
    `;
    
    inputElement.style.paddingRight = '30px';
    if (inputElement.parentNode) {
        inputElement.parentNode.insertBefore(wrapper, inputElement);
    }
    wrapper.appendChild(inputElement);
    wrapper.appendChild(dot);
    wrapper.appendChild(style);

    dot.addEventListener('click', (e) => { e.stopPropagation(); enhanceAndShow(inputElement); });
}

function findAndInjectDots() {
    if (!showEnhancerDot) return;
    const selector = 'input[type="text"]:not([readonly]), input[type="search"]:not([readonly]), textarea:not([readonly]), [contenteditable="true"]';
    document.querySelectorAll(selector).forEach(field => { if (field.offsetParent !== null) injectDot(field); });
}

function removeAllDots() {
    document.querySelectorAll('.enhancer-wrapper').forEach(wrapper => {
        const inputElement = wrapper.querySelector('input, textarea, [contenteditable="true"]');
        if (inputElement) {
            inputElement.removeAttribute('data-enhancer-injected');
            inputElement.style.paddingRight = ''; // Reset padding
            if (wrapper.parentNode) {
                wrapper.parentNode.insertBefore(inputElement, wrapper);
            }
        }
        wrapper.remove();
    });
}

// --- Observer Management ---
function startObserver() {
    if (observer) return; // Already running
    observer = new MutationObserver(findAndInjectDots);
    observer.observe(document.body, { childList: true, subtree: true });
}

function stopObserver() {
    if (observer) {
        observer.disconnect();
        observer = null;
    }
}

// --- Event Listeners ---
document.body.addEventListener('input', (e) => {
    if (isAiTextActive && currentTarget === e.target && getText(e.target) !== aiGeneratedText) {
        isAiTextActive = false;
    }
    if (getText(e.target).endsWith('//')) {
        enhanceAndShow(e.target);
    }
});

document.body.addEventListener('keydown', (e) => {
    if (!currentTarget || !enhancerPopup || enhancerPopup.style.opacity !== '1') return;
    
    if (e.altKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        if (isAiTextActive) {
            setText(currentTarget, originalText);
            isAiTextActive = false;
        } else {
            setText(currentTarget, aiGeneratedText);
            isAiTextActive = true;
        }
        return;
    }

    if (e.key === 'Enter') { hidePopup(); return; }
    if (e.key === 'Escape') { 
        setText(currentTarget, originalText);
        hidePopup(); 
        return; 
    }
});

document.body.addEventListener('mousedown', (e) => {
    if (enhancerPopup && enhancerPopup.style.opacity === '1' && !enhancerPopup.contains(e.target) && currentTarget !== e.target) {
        hidePopup();
    }
}, true);

// --- Storage Listener and Initial Run ---
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (changes.showDot !== undefined) {
        showEnhancerDot = changes.showDot.newValue;
        if (showEnhancerDot) {
            findAndInjectDots();
            startObserver();
        } else {
            removeAllDots();
            stopObserver();
        }
    }
});

chrome.storage.local.get('showDot', (result) => {
    showEnhancerDot = result.showDot ?? true;
    if (showEnhancerDot) {
        setTimeout(() => {
            findAndInjectDots();
            startObserver();
        }, 1000);
    }
});