package dev.crcardoza.budget;

import java.math.BigDecimal;
import java.util.List;

public record BudgetSummary(BigDecimal income, BigDecimal expenses, BigDecimal balance,
                            int count, List<CategoryTotal> categories) {
    public record CategoryTotal(String category, BigDecimal amount) {
    }
}
