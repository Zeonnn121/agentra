package com.agentra.backend.company.controller;

import com.agentra.backend.company.dto.CompanyRegistrationResponse;
import com.agentra.backend.company.dto.CompanyResponse;
import com.agentra.backend.company.dto.RegisterCompanyRequest;
import com.agentra.backend.company.service.CompanyService;
import com.agentra.backend.security.AuthenticatedUser;
import com.agentra.backend.user.entity.UserRole;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/companies")
public class CompanyController {

    private final CompanyService companyService;

    public CompanyController(CompanyService companyService) {
        this.companyService = companyService;
    }

    @PostMapping
    public ResponseEntity<CompanyRegistrationResponse> registerCompany(
            @Valid @RequestBody RegisterCompanyRequest request
    ) {
        CompanyRegistrationResponse response = companyService.registerCompany(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    // SUPER_ADMIN only (enforced in SecurityConfig)
    @GetMapping
    public ResponseEntity<List<CompanyResponse>> getAllCompanies() {
        return ResponseEntity.ok(companyService.getAllCompanies());
    }

    // COMPANY_ADMIN only — returns only the caller's own company
    @GetMapping("/me")
    public ResponseEntity<CompanyResponse> getMyCompany(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return ResponseEntity.ok(companyService.getCompanyById(currentUser.companyId()));
    }

    // SUPER_ADMIN can view any company; tenant users can only view their own
    @GetMapping("/{id}")
    public ResponseEntity<CompanyResponse> getCompanyById(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        boolean isSuperAdmin = currentUser.role() == UserRole.SUPER_ADMIN;
        if (!isSuperAdmin && !id.equals(currentUser.companyId())) {
            throw new AccessDeniedException("You do not have permission to access another company's data.");
        }
        return ResponseEntity.ok(companyService.getCompanyById(id));
    }
}