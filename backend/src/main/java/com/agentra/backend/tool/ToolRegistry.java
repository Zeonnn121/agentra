package com.agentra.backend.tool;

import com.agentra.backend.chat.model.AgentExecutionContext;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class ToolRegistry {

    private final Map<String, AgentTool> toolsByName;

    public ToolRegistry(List<AgentTool> builtInTools) {
        this.toolsByName = builtInTools.stream()
                .collect(Collectors.toMap(
                        AgentTool::name,
                        Function.identity(),
                        (a, b) -> a,
                        LinkedHashMap::new
                ));
    }

    public List<AgentTool> getAvailableTools(AgentExecutionContext context) {
        return toolsByName.values().stream()
                .filter(tool -> !tool.requiresAuth() || context.authenticated())
                .toList();
    }

    public Optional<AgentTool> findAuthorizedTool(String toolName, AgentExecutionContext context) {
        AgentTool tool = toolsByName.get(toolName);
        if (tool == null) {
            return Optional.empty();
        }
        if (tool.requiresAuth() && !context.authenticated()) {
            return Optional.empty();
        }
        return Optional.of(tool);
    }

    public List<Map<String, Object>> toGeminiFunctionDeclarations(List<AgentTool> tools) {
        return tools.stream()
                .map(tool -> {
                    Map<String, Object> declaration = new LinkedHashMap<>();
                    declaration.put("name", tool.name());
                    declaration.put("description", tool.description());
                    Map<String, Object> schema = tool.parametersSchema();
                    if (schema != null && !schema.isEmpty()) {
                        declaration.put("parameters", schema);
                    }
                    return declaration;
                })
                .toList();
    }

    public List<Map<String, Object>> toOpenAiTools(List<AgentTool> tools) {
        return tools.stream()
                .map(tool -> {
                    Map<String, Object> fn = new LinkedHashMap<>();
                    fn.put("name", tool.name());
                    fn.put("description", tool.description());
                    Map<String, Object> schema = tool.parametersSchema();
                    if (schema != null && !schema.isEmpty()) {
                        fn.put("parameters", schema);
                    } else {
                        fn.put("parameters", Map.of("type", "object", "properties", Map.of()));
                    }
                    return Map.<String, Object>of("type", "function", "function", fn);
                })
                .toList();
    }

    public List<Map<String, Object>> toAnthropicTools(List<AgentTool> tools) {
        return tools.stream()
                .map(tool -> {
                    Map<String, Object> declaration = new LinkedHashMap<>();
                    declaration.put("name", tool.name());
                    declaration.put("description", tool.description());
                    Map<String, Object> schema = tool.parametersSchema();
                    if (schema != null && !schema.isEmpty()) {
                        declaration.put("input_schema", schema);
                    } else {
                        declaration.put("input_schema", Map.of("type", "object", "properties", Map.of()));
                    }
                    return declaration;
                })
                .toList();
    }
}