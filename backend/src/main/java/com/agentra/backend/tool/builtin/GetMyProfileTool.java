package com.agentra.backend.tool.builtin;

import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.tool.AgentTool;
import com.agentra.backend.tool.ToolExecutionResult;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

@Component
public class GetMyProfileTool implements AgentTool {

    @Override
    public String name() {
        return "get_my_profile";
    }

    @Override
    public String description() {
        return "Returns the verified profile details (name, email, role) of the currently signed-in employee or admin.";
    }

    @Override
    public Map<String, Object> parametersSchema() {
        return null;
    }

    @Override
    public boolean requiresAuth() {
        return true;
    }

    @Override
    public ToolExecutionResult execute(AgentExecutionContext context, Map<String, Object> arguments) {
        if (!context.authenticated()) {
            return ToolExecutionResult.of(Map.of(
                    "authenticated", false,
                    "error", "Sign-in is required to view personal profile details."
            ));
        }

        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("authenticated", true);
        profile.put("name", context.userName());
        profile.put("email", context.userEmail());
        profile.put("role", context.role());
        profile.put("clearanceLevel", context.clearanceLevel());
        profile.put("department", context.department());
        return ToolExecutionResult.of(profile);
    }
}