(function initResumeImporter(global) {
  const MULTILINE_FIELDS = new Set([
    "profile.summary",
    "profile.skills",
    "profile.projects"
  ]);

  function normalizeText(text) {
    return global.ResumeAutofill
      ? global.ResumeAutofill.normalizeText(text)
      : String(text || "").toLowerCase().replace(/\s+/g, "");
  }

  function detectFileType(file) {
    const fileName = String(file && file.name || "").toLowerCase();
    if (fileName.endsWith(".json")) {
      return "json";
    }
    if (fileName.endsWith(".txt")) {
      return "txt";
    }
    if (fileName.endsWith(".md") || fileName.endsWith(".markdown")) {
      return "markdown";
    }
    if (fileName.endsWith(".pdf")) {
      return "pdf";
    }
    return "unknown";
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error || new Error("文件读取失败"));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsText(file, "utf-8");
    });
  }

  function findFieldByLabel(label) {
    const normalizedLabel = normalizeText(label);
    return global.ResumeProfileSchema.fieldDefinitions.find((field) => {
      return field.aliases.some((alias) => normalizedLabel === normalizeText(alias) || normalizedLabel.includes(normalizeText(alias)));
    }) || null;
  }

  function appendFieldValue(profile, path, text) {
    const currentValue = global.ResumeProfileSchema.getValueByPath(profile, path);
    const merged = currentValue ? String(currentValue).trim() + "\n" + text.trim() : text.trim();
    global.ResumeProfileSchema.setValueByPath(profile, path, merged);
  }

  function parseStructuredText(rawText) {
    const profile = global.ResumeProfileSchema.createEmptyProfile();
    const lines = String(rawText || "").split(/\r?\n/);
    let activeMultilinePath = "";

    lines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) {
        activeMultilinePath = "";
        return;
      }

      const matched = trimmed.match(/^([^:：]{1,24})[:：]\s*(.+)$/);
      if (matched) {
        const label = matched[1].trim();
        const value = matched[2].trim();
        const field = findFieldByLabel(label);
        if (field) {
          global.ResumeProfileSchema.setValueByPath(profile, field.path, value);
          activeMultilinePath = MULTILINE_FIELDS.has(field.path) ? field.path : "";
          return;
        }
      }

      if (activeMultilinePath) {
        appendFieldValue(profile, activeMultilinePath, trimmed);
      }
    });

    return profile;
  }

  function mergeProfiles(baseProfile, patchProfile) {
    const merged = JSON.parse(JSON.stringify(baseProfile));
    global.ResumeProfileSchema.fieldDefinitions.forEach((field) => {
      const patchValue = global.ResumeProfileSchema.getValueByPath(patchProfile, field.path);
      if (patchValue == null || String(patchValue).trim() === "") {
        return;
      }
      global.ResumeProfileSchema.setValueByPath(merged, field.path, patchValue);
    });
    return merged;
  }

  async function refineWithLlm(rawText, heuristicProfile, aiSettings) {
    if (!global.ResumeLlmClient || !aiSettings || !aiSettings.enabled || !aiSettings.apiKey) {
      return heuristicProfile;
    }

    const refinedProfile = await global.ResumeLlmClient.resumeTextToProfile({
      settings: aiSettings,
      rawText,
      schema: global.ResumeProfileSchema.fieldDefinitions
    });

    return mergeProfiles(heuristicProfile, refinedProfile);
  }

  async function importFile(file, options) {
    const fileType = detectFileType(file);
    if (fileType === "pdf") {
      throw new Error("当前版本还没有内置 PDF 文本抽取。建议先把 PDF 转成 TXT / Markdown / JSON，或下一步接入 pdf.js / OCR。");
    }
    if (fileType === "unknown") {
      throw new Error("暂不支持这个文件格式。当前支持 JSON / TXT / Markdown。");
    }

    const rawText = await readFileAsText(file);
    if (fileType === "json") {
      return {
        profile: JSON.parse(rawText),
        rawText,
        sourceType: fileType
      };
    }

    const heuristicProfile = parseStructuredText(rawText);
    const profile = await refineWithLlm(rawText, heuristicProfile, options && options.aiSettings);
    return {
      profile,
      rawText,
      sourceType: fileType
    };
  }

  global.ResumeImporter = {
    detectFileType,
    importFile,
    parseStructuredText,
    mergeProfiles
  };
})(window);
