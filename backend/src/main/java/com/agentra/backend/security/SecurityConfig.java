package com.agentra.backend.security;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            String body = """
                                    {"timestamp":"%s","status":401,"error":"Unauthorized","message":"Authentication is required to access this resource.","path":"%s"}
                                    """.formatted(OffsetDateTime.now(ZoneOffset.UTC), request.getRequestURI());
                            response.getWriter().write(body);
                        })
                        .accessDeniedHandler((request, response, accessDeniedException) -> {
                            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            String body = """
                                    {"timestamp":"%s","status":403,"error":"Forbidden","message":"You do not have permission to access this resource.","path":"%s"}
                                    """.formatted(OffsetDateTime.now(ZoneOffset.UTC), request.getRequestURI());
                            response.getWriter().write(body);
                        })
                )
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/companies").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/super-admin/login").permitAll()
                        .requestMatchers("/error").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/companies").hasRole("SUPER_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/companies/me").hasRole("COMPANY_ADMIN")
                        .requestMatchers("/api/ai-config/**").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/documents/**").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/documents/**").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/documents/**").hasAnyRole("COMPANY_ADMIN", "EMPLOYEE")
                        .requestMatchers(HttpMethod.GET, "/api/agents/me").hasAnyRole("COMPANY_ADMIN", "EMPLOYEE")
                        .requestMatchers(HttpMethod.PATCH, "/api/agents/me").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/chat").hasAnyRole("COMPANY_ADMIN", "EMPLOYEE")
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}