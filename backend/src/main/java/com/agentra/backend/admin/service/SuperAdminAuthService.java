package com.agentra.backend.admin.service;

import com.agentra.backend.admin.dto.SuperAdminAuthResponse;
import com.agentra.backend.admin.dto.SuperAdminLoginRequest;
import com.agentra.backend.common.exception.InvalidCredentialsException;
import com.agentra.backend.security.JwtService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Service
public class SuperAdminAuthService {

    private final String expectedUsername;
    private final String expectedPassword;
    private final JwtService jwtService;

    public SuperAdminAuthService(
            @Value("${superadmin.username}") String expectedUsername,
            @Value("${superadmin.password}") String expectedPassword,
            JwtService jwtService
    ) {
        this.expectedUsername = expectedUsername;
        this.expectedPassword = expectedPassword;
        this.jwtService = jwtService;
    }

    public SuperAdminAuthResponse login(SuperAdminLoginRequest request) {
        boolean usernameMatches = constantTimeEquals(request.username().trim(), expectedUsername);
        boolean passwordMatches = constantTimeEquals(request.password(), expectedPassword);

        if (!usernameMatches || !passwordMatches) {
            throw new InvalidCredentialsException("Invalid super admin credentials.");
        }

        String token = jwtService.generateSuperAdminToken(expectedUsername);
        return SuperAdminAuthResponse.bearer(token, jwtService.getExpirationMs(), expectedUsername);
    }

    private boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8)
        );
    }
}