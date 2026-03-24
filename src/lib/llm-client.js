(function initLlmClient(global) {
  function normalizeBaseUrl(baseUrl) {
    return String(baseUrl || "").trim().replace(/\/+$/, "");
  }

  function resolveChatCompletionsUrl(baseUrl) {
    const normalized = normalizeBaseUrl(baseUrl);
    if (!normalized) {
      return "";
    }
    if (/\/chat\/completions$/i.test(normalized)) {
      return normalized;
    }
    if (/\/v\d+$/i.test(normalized)) {
      return normalized + "/chat/completions";
    }
    return normalized + "/v1/chat/completions";
  }

  function stripCodeFence(text) {
    return String(text || "")
      .trim()
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/i, "")
      .trim();
  }

  function extractJsonBlock(text) {
    const cleaned = stripCodeFence(text);
    const firstObject = cleaned.indexOf("{");
    const lastObject = cleaned.lastIndexOf("}");
    if (firstObject !== -1 && lastObject !== -1 && lastObject > firstObject) {
      return cleaned.slice(firstObject, lastObject + 1);
    }
    const firstArray = cleaned.indexOf("[");
    const lastArray = cleaned.lastIndexOf("]");
    if (firstArray !== -1 && lastArray !== -1 && lastArray > firstArray) {
      return cleaned.slice(firstArray, lastArray + 1);
    }
    return cleaned;
  }

  function getMessageContent(responseJson) {
    const content = responseJson
      && responseJson.choices
      && responseJson.choices[0]
      && responseJson.choices[0].message
      && responseJson.choices[0].message.content;

    if (Array.isArray(content)) {
      return content.map((item) => item && item.text ? item.text : "").join("\n");
    }
    return String(content || "");
  }

  async function requestChatCompletion(settings, messages) {
    const url = resolveChatCompletionsUrl(settings.baseUrl);
    if (!url) {
      throw new Error("未配置 Base URL");
    }
    if (!settings.apiKey) {
      throw new Error("未配置 API Key");
    }
    if (!settings.model) {
      throw new Error("未配置模型名");
    }

    const controller = new AbortController();
    const timeoutId = global.setTimeout(() => controller.abort(), Number(settings.timeoutMs) || 15000);

    try {
      const response = await global.fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + settings.apiKey
        },
        body: JSON.stringify({
          model: settings.model,
          temperature: 0,
          messages
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error("接口请求失败: " + response.status + " " + response.statusText);
      }

      return response.json();
    } finally {
      global.clearTimeout(timeoutId);
    }
  }

  function buildFieldMatchMessages(payload) {
    const siteSummary = payload.siteContext && payload.siteContext.metadata
      ? JSON.stringify(payload.siteContext.metadata, null, 2)
      : "{}";

    const fieldLines = payload.fields.map((field, index) => {
      return [
        (index + 1) + ". 页面字段",
        "kind: " + field.kind,
        "descriptors: " + field.descriptors.join(" | ")
      ].join("\n");
    }).join("\n\n");

    const candidateLines = payload.candidates.map((candidate) => {
      return [
        "- path: " + candidate.path,
        "  label: " + candidate.label,
        "  value: " + candidate.value,
        "  aliases: " + candidate.aliases.join(" | ")
      ].join("\n");
    }).join("\n");

    return [
      {
        role: "system",
        content: [
          "你是招聘表单字段映射助手。",
          "任务是把页面字段映射到简历字段。",
          "只在非常确定时返回映射，不确定就返回空 path。",
          "只输出 JSON，不要输出解释。",
          "返回格式：{\"mappings\":[{\"fieldIndex\":1,\"path\":\"basic.name\",\"confidence\":0.98}]}"
        ].join("\n")
      },
      {
        role: "user",
        content: [
          "站点上下文：",
          siteSummary,
          "",
          "页面字段：",
          fieldLines,
          "",
          "可选简历字段：",
          candidateLines,
          "",
          "要求：",
          "1. fieldIndex 从 1 开始。",
          "2. path 只能从候选字段里选择。",
          "3. 不确定时 path 设为空字符串。",
          "4. confidence 取 0 到 1 之间的小数。"
        ].join("\n")
      }
    ];
  }

  function buildResumeParseMessages(payload) {
    const schemaLines = payload.schema.map((field) => {
      return [
        "- path: " + field.path,
        "  label: " + field.label,
        "  aliases: " + field.aliases.join(" | ")
      ].join("\n");
    }).join("\n");

    return [
      {
        role: "system",
        content: [
          "你是简历结构化助手。",
          "请把用户提供的简历文本提取为 JSON。",
          "只保留 schema 中出现的字段。",
          "无法确认的字段置为空字符串。",
          "只输出 JSON，不要输出解释。"
        ].join("\n")
      },
      {
        role: "user",
        content: [
          "schema 字段如下：",
          schemaLines,
          "",
          "简历原文：",
          payload.rawText
        ].join("\n")
      }
    ];
  }

  async function matchFields(payload) {
    const responseJson = await requestChatCompletion(payload.settings, buildFieldMatchMessages(payload));
    const rawText = getMessageContent(responseJson);
    const parsed = JSON.parse(extractJsonBlock(rawText));
    const mappings = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.mappings) ? parsed.mappings : []);

    return {
      rawText,
      mappings
    };
  }

  async function testConnection(settings) {
    const responseJson = await requestChatCompletion(settings, [
      {
        role: "system",
        content: "你是接口连通性测试助手。"
      },
      {
        role: "user",
        content: "只回复 OK"
      }
    ]);

    return {
      ok: true,
      content: getMessageContent(responseJson)
    };
  }

  async function resumeTextToProfile(payload) {
    const responseJson = await requestChatCompletion(payload.settings, buildResumeParseMessages(payload));
    const rawText = getMessageContent(responseJson);
    return JSON.parse(extractJsonBlock(rawText));
  }

  global.ResumeLlmClient = {
    normalizeBaseUrl,
    resolveChatCompletionsUrl,
    matchFields,
    resumeTextToProfile,
    testConnection
  };
})(window);
