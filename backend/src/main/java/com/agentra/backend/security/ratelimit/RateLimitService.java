package com.agentra.backend.security.ratelimit;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import org.springframework.stereotype.Service;

import java.time.Duration;

@Service
public class RateLimitService {

    private final Cache<String, Bucket> bucketCache;

    public RateLimitService() {
        this.bucketCache = Caffeine.newBuilder()
                .maximumSize(50_000)
                .expireAfterAccess(Duration.ofMinutes(15))
                .build();
    }

    public ConsumptionProbe tryConsume(String bucketKey, int capacityPerMinute) {
        int safeCapacity = Math.max(1, capacityPerMinute);
        Bucket bucket = bucketCache.get(bucketKey, key -> createBucket(safeCapacity));
        return bucket.tryConsumeAndReturnRemaining(1);
    }

    private Bucket createBucket(int capacityPerMinute) {
        return Bucket.builder()
                .addLimit(limit -> limit
                        .capacity(capacityPerMinute)
                        .refillGreedy(capacityPerMinute, Duration.ofMinutes(1)))
                .build();
    }
}
