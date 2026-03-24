(function initPopup(global) {
  const input = document.getElementById("profile-input");
  const status = document.getElementById("status");
  const fieldList = document.getElementById("field-list");
  const saveButton = document.getElementById("save-profile");
  const runButton = document.getElementById("run-fill");
  const clearButton = document.getElementById("clear-profile");
  const sampleButton = document.getElementById("load-sample");
  const resumeFileInput = document.getElementById("resume-file");
  const importFileButton = document.getElementById("import-file");
  const aiEnabled = document.getElementById("ai-enabled");
  const aiBaseUrl = document.getElementById("ai-base-url");
  const aiApiKey = document.getElementById("ai-api-key");
  const aiModel = document.getElementById("ai-model");
  const aiTimeoutMs = document.getElementById("ai-timeout-ms");
  const saveAiButton = document.getElementById("save-ai");
  const testAiButton = document.getElementById("test-ai");

  function setStatus(message, isError) {
    status.textContent = message;
    status.style.color = isError ? "#b42318" : "#5a6668";
  }

  function renderFieldList() {
    fieldList.textContent = global.ResumeProfileSchema.fieldDefinitions
      .map((item) => item.path + " -> " + item.label)
      .join("\n");
  }

  async function renderStoredProfile() {
    const storedProfile = await global.ResumeStorage.getProfile();
    const data = storedProfile || global.ResumeProfileSchema.createEmptyProfile();
    input.value = JSON.stringify(data, null, 2);
  }

  async function renderAiSettings() {
    const settings = await global.ResumeStorage.getAiSettings();
    aiEnabled.checked = Boolean(settings.enabled);
    aiBaseUrl.value = settings.baseUrl || "";
    aiApiKey.value = settings.apiKey || "";
    aiModel.value = settings.model || "";
    aiTimeoutMs.value = settings.timeoutMs || 15000;
  }

  function collectAiSettings() {
    return {
      enabled: aiEnabled.checked,
      baseUrl: aiBaseUrl.value.trim(),
      apiKey: aiApiKey.value.trim(),
      model: aiModel.value.trim(),
      timeoutMs: Number(aiTimeoutMs.value) || 15000
    };
  }

  async function saveProfile() {
    try {
      const parsed = JSON.parse(input.value);
      await global.ResumeStorage.saveProfile(parsed);
      setStatus("简历已保存，可以去招聘官网执行自动填写。", false);
    } catch (error) {
      setStatus("JSON 解析失败：" + error.message, true);
    }
  }

  async function clearProfile() {
    await global.ResumeStorage.clearProfile();
    input.value = JSON.stringify(global.ResumeProfileSchema.createEmptyProfile(), null, 2);
    setStatus("已清空本地简历。", false);
  }

  function loadSample() {
    input.value = JSON.stringify(global.ResumeProfileSchema.sampleProfile, null, 2);
    setStatus("已加载示例简历，确认后点击保存。", false);
  }

  async function importResumeFile() {
    const file = resumeFileInput.files && resumeFileInput.files[0];
    if (!file) {
      setStatus("先选择一个简历文件。", true);
      return;
    }

    try {
      const aiSettings = collectAiSettings();
      const result = await global.ResumeImporter.importFile(file, { aiSettings });
      input.value = JSON.stringify(result.profile, null, 2);
      const aiSuffix = result.sourceType === "json"
        ? ""
        : (aiSettings.enabled && aiSettings.apiKey ? "，已尝试用 AI 补全" : "，当前仅做规则提取");
      setStatus("已从 " + result.sourceType.toUpperCase() + " 导入简历" + aiSuffix + "。记得检查后保存。", false);
    } catch (error) {
      setStatus("导入失败：" + error.message, true);
    }
  }

  async function saveAiSettings() {
    const settings = collectAiSettings();
    await global.ResumeStorage.saveAiSettings(settings);
    setStatus("AI 配置已保存。", false);
  }

  async function testAiSettings() {
    try {
      const settings = collectAiSettings();
      const result = await global.ResumeLlmClient.testConnection(settings);
      setStatus("AI 接口连通成功：" + (result.content || "OK"), false);
    } catch (error) {
      setStatus("AI 接口测试失败：" + error.message, true);
    }
  }

  async function runFillOnCurrentTab() {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const currentTab = tabs[0];
      if (!currentTab || !currentTab.id) {
        setStatus("没有找到当前标签页。", true);
        return;
      }
      const response = await chrome.tabs.sendMessage(currentTab.id, { type: "RUN_AUTOFILL" });
      if (!response || !response.ok) {
        setStatus("页面未成功填写，可能当前页面不是常规表单，或还没有保存简历。", true);
        return;
      }

      const llmInfo = response.result && response.result.llm && response.result.llm.matchedCount
        ? "，AI 匹配 " + response.result.llm.matchedCount + " 个"
        : "";
      const llmError = response.result && response.result.llm && response.result.llm.error
        ? "，AI 回退失败"
        : "";
      setStatus("当前页面已填写 " + response.result.filledCount + " 个字段" + llmInfo + llmError + "。", false);
    } catch (error) {
      setStatus("触发自动填写失败：" + error.message, true);
    }
  }

  saveButton.addEventListener("click", saveProfile);
  clearButton.addEventListener("click", clearProfile);
  sampleButton.addEventListener("click", loadSample);
  importFileButton.addEventListener("click", importResumeFile);
  runButton.addEventListener("click", runFillOnCurrentTab);
  saveAiButton.addEventListener("click", saveAiSettings);
  testAiButton.addEventListener("click", testAiSettings);

  renderFieldList();
  renderStoredProfile();
  renderAiSettings();
  setStatus("已加载本地配置。", false);
})(window);
