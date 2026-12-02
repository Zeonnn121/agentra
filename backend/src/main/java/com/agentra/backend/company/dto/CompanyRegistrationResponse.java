package com.agentra.backend.company.dto;

import com.agentra.backend.agent.dto.AgentSummaryResponse;

public record CompanyRegistrationResponse(
        CompanyResponse company,
        AgentSummaryResponse defaultAgent
) {
}