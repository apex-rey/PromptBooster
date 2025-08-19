// popup.js - Version 9.1 | The Royal Scribe with Debounced Autosave

document.addEventListener('DOMContentLoaded', () => {
    // --- Element References ---
    const elements = {
        apiKeyInput: document.getElementById('apiKey'),
        providerRadios: document.querySelectorAll('input[name="provider"]'),
        tempSlider: document.getElementById('temperature'),
        tempValue: document.getElementById('tempValue'),
        wordLimitSlider: document.getElementById('wordLimit'),
        wordLimitValue: document.getElementById('wordLimitValue'),
        showDotToggle: document.getElementById('showDot'),
        resetButton: document.getElementById('resetButton')
    };

    // --- Default Settings ---
    const DEFAULTS = {
        apiProvider: 'gemini',
        temperature: 0.7,
        wordLimit: 25,
        showDot: true
    };
    
    // --- Utility Functions ---
    /**
     * Debounce function to limit the rate at which a function gets called.
     */
    function debounce(func, delay = 250) {
        let timeout;
        return function(...args) {
            clearTimeout(timeout);
            timeout = setTimeout(() => {
                func.apply(this, args);
            }, delay);
        };
    }

    // --- Core Functions ---
    /** Saves a specific key-value pair to chrome.storage. */
    function saveSetting(key, value) {
        chrome.storage.local.set({ [key]: value });
    }
    
    /** Removes a key from chrome.storage. */
    function removeSetting(key) {
        chrome.storage.local.remove(key);
    }

    /** Updates the UI display from slider values. */
    function updateDisplays() {
        elements.tempValue.textContent = parseFloat(elements.tempSlider.value).toFixed(1);
        elements.wordLimitValue.textContent = `${elements.wordLimitSlider.value} words`;
    }

    /** Loads all settings and populates the UI. */
    function loadSettings() {
        const keysToGet = ['apiKey', 'apiProvider', 'temperature', 'wordLimit', 'showDot'];
        chrome.storage.local.get(keysToGet, (result) => {
            elements.apiKeyInput.value = result.apiKey || '';
            const provider = result.apiProvider || DEFAULTS.apiProvider;
            document.querySelector(`input[name="provider"][value="${provider}"]`).checked = true;
            elements.tempSlider.value = result.temperature ?? DEFAULTS.temperature;
            elements.wordLimitSlider.value = result.wordLimit ?? DEFAULTS.wordLimit;
            elements.showDotToggle.checked = result.showDot ?? DEFAULTS.showDot;
            updateDisplays();
        });
    }

    // --- Event Listeners Setup ---
    
    // Debounced save functions for sliders
    const debouncedSaveTemp = debounce((value) => saveSetting('temperature', parseFloat(value)));
    const debouncedSaveWordLimit = debounce((value) => saveSetting('wordLimit', parseInt(value, 10)));

    // Save radio button changes immediately on click
    elements.providerRadios.forEach(radio => {
        radio.addEventListener('change', (e) => saveSetting('apiProvider', e.target.value));
    });

    // Save API key on blur. If empty, remove it from storage.
    elements.apiKeyInput.addEventListener('blur', (e) => {
        const key = e.target.value.trim();
        if (key) {
            saveSetting('apiKey', key);
        } else {
            removeSetting('apiKey');
        }
    });
    
    // Update slider display in real-time and trigger debounced save
    elements.tempSlider.addEventListener('input', (e) => {
        updateDisplays();
        debouncedSaveTemp(e.target.value);
    });
    elements.wordLimitSlider.addEventListener('input', (e) => {
        updateDisplays();
        debouncedSaveWordLimit(e.target.value);
    });

    // Save toggle switch changes immediately
    elements.showDotToggle.addEventListener('change', (e) => {
        saveSetting('showDot', e.target.checked);
    });

    // Handle reset button click
    elements.resetButton.addEventListener('click', (e) => {
        e.preventDefault();
        // Clear API Key field, but don't clear the stored key itself
        // elements.apiKeyInput.value = ''; 
        document.querySelector(`input[name="provider"][value="${DEFAULTS.apiProvider}"]`).checked = true;
        elements.tempSlider.value = DEFAULTS.temperature;
        elements.wordLimitSlider.value = DEFAULTS.wordLimit;
        elements.showDotToggle.checked = DEFAULTS.showDot;
        updateDisplays();
        // Save the default settings to storage
        chrome.storage.local.set(DEFAULTS);
    });

    // --- Initial Load ---
    loadSettings();
});