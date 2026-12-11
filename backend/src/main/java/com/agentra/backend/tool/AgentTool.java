package com.agentra.backend.tool;

import com.agentra.backend.chat.model.AgentExecutionContext;

import java.util.Map;

public interface AgentTool {

    String name();

    String description();

    /**
     * Return a JSON Schema map (type, properties, required) or null if the tool takes no parameters.
     */
    Map<String, Object> parametersSchema();

    /**
     * When true, this tool is hidden from and blocked for anonymous public widget visitors.
     */
    boolean requiresAuth();

    ToolExecutionResult execute(AgentExecutionContext context, Map<String, Object> arguments);
}