package com.agentra.backend.company.service;

import com.agentra.backend.agent.dto.AgentSummaryResponse;
import com.agentra.backend.agent.entity.Agent;
import com.agentra.backend.agent.service.AgentService;
import com.agentra.backend.common.exception.DuplicateResourceException;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.company.dto.CompanyRegistrationResponse;
import com.agentra.backend.company.dto.CompanyResponse;
import com.agentra.backend.company.dto.RegisterCompanyRequest;
import com.agentra.backend.company.entity.Company;
import com.agentra.backend.company.repository.CompanyRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class CompanyService {

    private final CompanyRepository companyRepository;
    private final AgentService agentService;

    public CompanyService(CompanyRepository companyRepository, AgentService agentService) {
        this.companyRepository = companyRepository;
        this.agentService = agentService;
    }

    @Transactional
    public CompanyRegistrationResponse registerCompany(RegisterCompanyRequest request) {
        String normalizedName = request.name().trim();
        String normalizedSlug = request.slug().trim();

        if (companyRepository.existsBySlug(normalizedSlug)) {
            throw new DuplicateResourceException("A company with slug '" + normalizedSlug + "' already exists.");
        }

        Company company = new Company(normalizedName, normalizedSlug);
        Company savedCompany = companyRepository.save(company);

        Agent defaultAgent = agentService.createDefaultAgentForCompany(
                savedCompany.getId(),
                savedCompany.getName()
        );

        return new CompanyRegistrationResponse(
                CompanyResponse.from(savedCompany),
                AgentSummaryResponse.from(defaultAgent)
        );
    }

    @Transactional(readOnly = true)
    public List<CompanyResponse> getAllCompanies() {
        return companyRepository.findAll()
                .stream()
                .map(CompanyResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public CompanyResponse getCompanyById(UUID id) {
        Company company = companyRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Company not found with id: " + id));
        return CompanyResponse.from(company);
    }
}