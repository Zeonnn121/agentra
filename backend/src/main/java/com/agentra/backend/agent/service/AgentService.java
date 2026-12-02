package com.agentra.backend.agent.service;

import com.agentra.backend.agent.entity.Agent;
import com.agentra.backend.agent.repository.AgentRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class AgentService {

    private final AgentRepository agentRepository;

    public AgentService(AgentRepository agentRepository) {
        this.agentRepository = agentRepository;
    }

    public Agent createDefaultAgentForCompany(UUID companyId, String companyName) {
        String defaultAgentName = companyName + " Assistant";
        String defaultSystemPrompt =
                "You are the internal AI assistant for " + companyName + ". "
                        + "Answer employee questions accurately using only approved company documents and policies. "
                        + "If the requested information is not available in the company's knowledge base, clearly state that you do not know.";

        // Kept inactive (false) until the company configures its Gemini API key and settings
        Agent defaultAgent = new Agent(
                companyId,
                defaultAgentName,
                defaultSystemPrompt,
                false
        );

        return agentRepository.save(defaultAgent);
    }

    public List<Agent> getAgentsByCompanyId(UUID companyId) {
        return agentRepository.findByCompanyId(companyId);
    }
}