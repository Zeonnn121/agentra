package com.agentra.backend.agent.controller;

import com.agentra.backend.agent.dto.AgentSummaryResponse;
import com.agentra.backend.agent.dto.UpdateAgentRequest;
import com.agentra.backend.agent.service.AgentService;
import com.agentra.backend.security.AuthenticatedUser;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/agents")
public class AgentController {

    private final AgentService agentService;

    public AgentController(AgentService agentService) {
        this.agentService = agentService;
    }

    @GetMapping("/me")
    public ResponseEntity<AgentSummaryResponse> getMyAgent(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return ResponseEntity.ok(agentService.getCompanyAgent(currentUser.companyId()));
    }

    @PatchMapping("/me")
    public ResponseEntity<AgentSummaryResponse> updateMyAgent(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody UpdateAgentRequest request
    ) {
        return ResponseEntity.ok(agentService.updateCompanyAgent(currentUser.companyId(), request));
    }
}