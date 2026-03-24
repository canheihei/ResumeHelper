(function initContent(global) {
  const PANEL_ID = "resume-helper-widget";
  const TOAST_ID = "resume-helper-toast";

  function ensurePanel() {
    if (document.getElementById(PANEL_ID)) {
      return;
    }

    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.innerHTML = [
      "<button type='button' data-role='fill'>简历填表</button>",
      "<button type='button' data-role='hide'>隐藏</button>"
    ].join("");

    Object.assign(panel.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "2147483647",
      display: "flex",
      gap: "8px",
      padding: "10px",
      borderRadius: "999px",
      background: "rgba(18, 18, 18, 0.92)",
      boxShadow: "0 10px 24px rgba(0, 0, 0, 0.2)"
    });

    Array.from(panel.querySelectorAll("button")).forEach((button) => {
      Object.assign(button.style, {
        border: "0",
        borderRadius: "999px",
        padding: "8px 14px",
        cursor: "pointer",
        fontSize: "13px",
        color: "#111",
        background: button.dataset.role === "fill" ? "#9fe870" : "#f5f5f5"
      });
    });

    panel.addEventListener("click", async (event) => {
      const target = event.target;
      if (!(target instanceof HTMLButtonElement)) {
        return;
      }
      if (target.dataset.role === "hide") {
        panel.remove();
        return;
      }
      if (target.dataset.role === "fill") {
        await runAutofill();
      }
    });

    document.documentElement.appendChild(panel);
  }

  function showToast(message) {
    let toast = document.getElementById(TOAST_ID);
    if (!toast) {
      toast = document.createElement("div");
      toast.id = TOAST_ID;
      Object.assign(toast.style, {
        position: "fixed",
        right: "16px",
        bottom: "72px",
        zIndex: "2147483647",
        maxWidth: "320px",
        padding: "10px 14px",
        borderRadius: "12px",
        background: "#111",
        color: "#fff",
        fontSize: "13px",
        lineHeight: "1.5",
        boxShadow: "0 10px 24px rgba(0, 0, 0, 0.2)"
      });
      document.documentElement.appendChild(toast);
    }
    toast.textContent = message;
    clearTimeout(showToast.timer);
    showToast.timer = global.setTimeout(() => {
      if (toast) {
        toast.remove();
      }
    }, 2600);
  }

  async function runAutofill() {
    const profile = await global.ResumeStorage.getProfile();
    if (!profile) {
      showToast("还没有保存简历。先在插件弹窗里导入 JSON 简历。");
      return { ok: false, reason: "missing-profile" };
    }
    const result = await global.ResumeSiteAdapters.run(profile, document);
    if (!result.filledCount) {
      showToast("没有识别到可自动填写的字段，建议为这个站点补充专用适配规则。");
      return { ok: false, reason: "no-fields", result };
    }
    const llmSuffix = result.llm && result.llm.matchedCount
      ? "，其中 AI 匹配 " + result.llm.matchedCount + " 个"
      : "";
    const llmErrorSuffix = result.llm && result.llm.error
      ? "，AI 回退失败"
      : "";
    showToast("已通过 " + result.adapter + " 适配器填写 " + result.filledCount + " 个字段" + llmSuffix + llmErrorSuffix + "。");
    return { ok: true, result };
  }

  if (global.chrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || message.type !== "RUN_AUTOFILL") {
        return;
      }
      runAutofill().then(sendResponse);
      return true;
    });
  }

  if (document.querySelectorAll("input, textarea, select, [role='combobox'], [contenteditable='true']").length >= 3) {
    ensurePanel();
  } else {
    global.setTimeout(() => {
      if (document.querySelectorAll("input, textarea, select, [role='combobox'], [contenteditable='true']").length >= 3) {
        ensurePanel();
      }
    }, 1500);
  }
})(window);
