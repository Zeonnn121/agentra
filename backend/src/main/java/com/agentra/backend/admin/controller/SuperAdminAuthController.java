package com.agentra.backend.admin.controller;

import com.agentra.backend.admin.dto.SuperAdminAuthResponse;
import com.agentra.backend.admin.dto.SuperAdminLoginRequest;
import com.agentra.backend.admin.service.SuperAdminAuthService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/super-admin")
public class SuperAdminAuthController {

    private final SuperAdminAuthService superAdminAuthService;

    public SuperAdminAuthController(SuperAdminAuthService superAdminAuthService) {
        this.superAdminAuthService = superAdminAuthService;
    }

    @PostMapping("/login")
    public ResponseEntity<SuperAdminAuthResponse> login(@Valid @RequestBody SuperAdminLoginRequest request) {
        return ResponseEntity.ok(superAdminAuthService.login(request));
    }
}