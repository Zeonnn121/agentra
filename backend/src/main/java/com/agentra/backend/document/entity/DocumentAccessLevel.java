package com.agentra.backend.document.entity;

public enum DocumentAccessLevel {
    PUBLIC(0),
    INTERNAL(1),
    MANAGER(2),
    ADMIN_ONLY(3);

    private final int minClearanceLevel;

    DocumentAccessLevel(int minClearanceLevel) {
        this.minClearanceLevel = minClearanceLevel;
    }

    public int getMinClearanceLevel() {
        return minClearanceLevel;
    }
}
