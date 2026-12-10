package com.agentra.backend.agent.service;

import com.agentra.backend.agent.dto.AgentSummaryResponse;
import com.agentra.backend.agent.dto.UpdateAgentRequest;
import com.agentra.backend.agent.entity.Agent;
import com.agentra.backend.agent.repository.AgentRepository;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.UUID;

@Service
public class AgentService {

    private final AgentRepository agentRepository;

    public AgentService(AgentRepository agentRepository) {
        this.agentRepository = agentRepository;
    }

    @Transactional
    public Agent createDefaultAgentForCompany(UUID companyId, String companyName) {
        String defaultName = companyName + " Assistant";
        String defaultPrompt = "You are the official AI assistant for " + companyName
                + ". Answer employee and customer questions accurately, clearly, and professionally.";

        Agent agent = new Agent(companyId, defaultName, defaultPrompt, false);
        return agentRepository.save(agent);
    }

    @Transactional(readOnly = true)
    public AgentSummaryResponse getCompanyAgent(UUID companyId) {
        Agent agent = agentRepository.findByCompanyId(companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Agent not found for this company."));
        return AgentSummaryResponse.from(agent);
    }

    @Transactional
    public AgentSummaryResponse updateCompanyAgent(UUID companyId, UpdateAgentRequest request) {
        Agent agent = agentRepository.findByCompanyId(companyId)
                .orElseGet(() -> new Agent(
                        companyId,
                        request.name().trim(),
                        request.systemPrompt().trim(),
                        request.isActive()
                ));

        agent.setName(request.name().trim());
        agent.setSystemPrompt(request.systemPrompt().trim());
        agent.setActive(request.isActive());

        if (request.allowedOrigins() != null) {
            String trimmedOrigins = request.allowedOrigins().trim();
            agent.setAllowedOrigins(trimmedOrigins.isEmpty() ? null : trimmedOrigins);
        }

        if (request.authMode() != null && !request.authMode().isBlank()) {
            agent.setAuthMode(request.authMode().trim().toUpperCase(Locale.ROOT));
        }

        Agent saved = agentRepository.save(agent);
        return AgentSummaryResponse.from(saved);
    }
}