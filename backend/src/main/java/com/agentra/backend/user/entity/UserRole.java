package com.agentra.backend.user.entity;

public enum UserRole {
    SUPER_ADMIN(3),
    COMPANY_ADMIN(3),
    MANAGER(2),
    EMPLOYEE(1);

    private final int clearanceLevel;

    UserRole(int clearanceLevel) {
        this.clearanceLevel = clearanceLevel;
    }

    public int getClearanceLevel() {
        return clearanceLevel;
    }
}