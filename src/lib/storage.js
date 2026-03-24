(function initStorage(global) {
  const STORAGE_KEYS = {
    profile: "resumeHelper.profile",
    aiSettings: "resumeHelper.aiSettings"
  };
  const DEFAULT_AI_SETTINGS = {
    enabled: false,
    baseUrl: "https://api.openai.com/v1",
    apiKey: "",
    model: "gpt-4.1-mini",
    timeoutMs: 15000
  };

  function hasChromeStorage() {
    return Boolean(global.chrome && chrome.storage && chrome.storage.local);
  }

  function cloneValue(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function saveObject(key, value) {
    if (hasChromeStorage()) {
      return chrome.storage.local.set({ [key]: value });
    }
    global.localStorage.setItem(key, JSON.stringify(value));
    return Promise.resolve();
  }

  async function getObject(key, fallbackValue) {
    if (hasChromeStorage()) {
      const result = await chrome.storage.local.get(key);
      if (result[key] == null) {
        return cloneValue(fallbackValue);
      }
      return result[key];
    }
    const raw = global.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : cloneValue(fallbackValue);
  }

  function removeObject(key) {
    if (hasChromeStorage()) {
      return chrome.storage.local.remove(key);
    }
    global.localStorage.removeItem(key);
    return Promise.resolve();
  }

  function saveProfile(profile) {
    return saveObject(STORAGE_KEYS.profile, profile);
  }

  function getProfile() {
    return getObject(STORAGE_KEYS.profile, null);
  }

  function clearProfile() {
    return removeObject(STORAGE_KEYS.profile);
  }

  function saveAiSettings(settings) {
    const merged = {
      ...DEFAULT_AI_SETTINGS,
      ...(settings || {})
    };
    return saveObject(STORAGE_KEYS.aiSettings, merged);
  }

  async function getAiSettings() {
    const stored = await getObject(STORAGE_KEYS.aiSettings, DEFAULT_AI_SETTINGS);
    return {
      ...DEFAULT_AI_SETTINGS,
      ...(stored || {})
    };
  }

  function clearAiSettings() {
    return removeObject(STORAGE_KEYS.aiSettings);
  }

  global.ResumeStorage = {
    saveProfile,
    getProfile,
    clearProfile,
    saveAiSettings,
    getAiSettings,
    clearAiSettings,
    storageKeys: STORAGE_KEYS,
    defaultAiSettings: DEFAULT_AI_SETTINGS
  };
})(window);
