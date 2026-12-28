package com.agentra.backend.aiconfig.entity;

import java.util.List;

public enum AiProvider {
    GEMINI(
            "Google Gemini",
            "https://generativelanguage.googleapis.com",
            true,
            List.of("gemini-2.5-flash", "gemini-2.5-pro", "gemini-3.5-flash-lite")
    ),
    OPENAI(
            "OpenAI",
            "https://api.openai.com/v1",
            true,
            List.of("gpt-4o", "gpt-4o-mini", "o3-mini")
    ),
    ANTHROPIC(
            "Anthropic Claude",
            "https://api.anthropic.com",
            true,
            List.of("claude-sonnet-4-20250514", "claude-3-5-haiku-latest")
    ),
    GROQ(
            "Groq",
            "https://api.groq.com/openai/v1",
            true,
            List.of("llama-3.3-70b-versatile", "mixtral-8x7b-32768")
    ),
    OPENROUTER(
            "OpenRouter",
            "https://openrouter.ai/api/v1",
            true,
            List.of("openai/gpt-4o-mini", "anthropic/claude-3.5-sonnet", "google/gemini-2.5-flash")
    ),
    MISTRAL(
            "Mistral AI",
            "https://api.mistral.ai/v1",
            true,
            List.of("mistral-large-latest", "mistral-small-latest")
    ),
    DEEPSEEK(
            "DeepSeek",
            "https://api.deepseek.com/v1",
            true,
            List.of("deepseek-chat", "deepseek-reasoner")
    ),
    OLLAMA(
            "Ollama (Local)",
            "http://localhost:11434/v1",
            false,
            List.of("llama3.2", "qwen2.5", "mistral")
    ),
    OPENAI_COMPATIBLE(
            "Custom OpenAI-Compatible",
            "",
            false,
            List.of()
    );

    private final String displayName;
    private final String defaultBaseUrl;
    private final boolean requiresApiKey;
    private final List<String> exampleModels;

    AiProvider(String displayName, String defaultBaseUrl, boolean requiresApiKey, List<String> exampleModels) {
        this.displayName = displayName;
        this.defaultBaseUrl = defaultBaseUrl;
        this.requiresApiKey = requiresApiKey;
        this.exampleModels = exampleModels;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getDefaultBaseUrl() {
        return defaultBaseUrl;
    }

    public boolean isRequiresApiKey() {
        return requiresApiKey;
    }

    public List<String> getExampleModels() {
        return exampleModels;
    }
}
