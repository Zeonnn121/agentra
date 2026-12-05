package com.agentra.backend.document.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

@Service
public class SupabaseStorageService {

    private final RestClient restClient;
    private final String bucket;

    public SupabaseStorageService(
            @Value("${supabase.url}") String supabaseUrl,
            @Value("${supabase.service-role-key}") String serviceRoleKey,
            @Value("${supabase.storage-bucket}") String bucket
    ) {
        String normalizedUrl = supabaseUrl.endsWith("/")
                ? supabaseUrl.substring(0, supabaseUrl.length() - 1)
                : supabaseUrl;

        this.bucket = bucket.trim();
        this.restClient = RestClient.builder()
                .baseUrl(normalizedUrl)
                .defaultHeader("apikey", serviceRoleKey.trim())
                .defaultHeader("Authorization", "Bearer " + serviceRoleKey.trim())
                .build();
    }

    public void uploadFile(String storagePath, byte[] bytes, String contentType) {
        try {
            restClient.post()
                    .uri("/storage/v1/object/{bucket}/" + storagePath, bucket)
                    .contentType(MediaType.parseMediaType(contentType))
                    .header("x-upsert", "false")
                    .body(bytes)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException ex) {
            throw new IllegalStateException(
                    "Supabase Storage upload failed (" + ex.getStatusCode() + "): " + ex.getResponseBodyAsString(),
                    ex
            );
        }
    }

    public byte[] downloadFile(String storagePath) {
        try {
            byte[] data = restClient.get()
                    .uri("/storage/v1/object/{bucket}/" + storagePath, bucket)
                    .retrieve()
                    .body(byte[].class);

            if (data == null || data.length == 0) {
                throw new IllegalStateException("Downloaded file from Supabase Storage is empty: " + storagePath);
            }
            return data;
        } catch (RestClientResponseException ex) {
            throw new IllegalStateException(
                    "Failed to download file from Supabase Storage (" + ex.getStatusCode() + "): "
                            + ex.getResponseBodyAsString(),
                    ex
            );
        }
    }

    public void deleteFile(String storagePath) {
        try {
            restClient.delete()
                    .uri("/storage/v1/object/{bucket}/" + storagePath, bucket)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException ex) {
            throw new IllegalStateException(
                    "Supabase Storage delete failed (" + ex.getStatusCode() + "): " + ex.getResponseBodyAsString(),
                    ex
            );
        }
    }
}