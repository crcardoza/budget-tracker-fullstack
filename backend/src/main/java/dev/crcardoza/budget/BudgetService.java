package dev.crcardoza.budget;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BudgetService {
    private final BudgetRepository repository;
    private final Clock clock;

    public BudgetService(BudgetRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    public List<BudgetEntry> list(YearMonth month) {
        return repository.findMonth(month);
    }

    @Transactional
    public BudgetEntry create(EntryRequest request) {
        repository.lockLedger();
        return repository.insert(normalize(request));
    }

    @Transactional
    public BudgetEntry update(long id, EntryRequest request) {
        repository.lockLedger();
        if (!repository.update(id, normalize(request))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found");
        }
        return repository.find(id).orElseThrow();
    }

    @Transactional
    public void delete(long id) {
        repository.lockLedger();
        if (!repository.delete(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found");
        }
    }

    public BudgetSummary summary(YearMonth month) {
        List<BudgetEntry> entries = list(month);
        BigDecimal income = new BigDecimal("0.00");
        BigDecimal expenses = new BigDecimal("0.00");
        Map<String, BigDecimal> categories = new TreeMap<>();
        for (BudgetEntry entry : entries) {
            if (entry.type() == EntryType.INCOME) {
                income = income.add(entry.amount());
            } else {
                expenses = expenses.add(entry.amount());
                categories.merge(entry.category(), entry.amount(), BigDecimal::add);
            }
        }
        List<BudgetSummary.CategoryTotal> totals = categories.entrySet().stream()
                .map(item -> new BudgetSummary.CategoryTotal(item.getKey(), item.getValue()))
                .sorted(Comparator.comparing(BudgetSummary.CategoryTotal::amount).reversed())
                .toList();
        return new BudgetSummary(income, expenses, income.subtract(expenses), entries.size(), totals);
    }

    @Transactional
    public List<BudgetEntry> seedDemo() {
        repository.lockLedger();
        if (repository.count() != 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Demo is only available for an empty ledger");
        }
        LocalDate start = YearMonth.now(clock).atDay(1);
        List<BudgetEntry> demo = new ArrayList<>();
        demo.add(create(new EntryRequest(EntryType.INCOME, "Monthly salary", "Work", new BigDecimal("3500.00"), start)));
        demo.add(create(new EntryRequest(EntryType.INCOME, "Freelance project", "Work", new BigDecimal("400.00"), start.plusDays(2))));
        demo.add(create(new EntryRequest(EntryType.EXPENSE, "Apartment rent", "Housing", new BigDecimal("1100.00"), start)));
        demo.add(create(new EntryRequest(EntryType.EXPENSE, "Weekly groceries", "Food", new BigDecimal("145.60"), start.plusDays(3))));
        demo.add(create(new EntryRequest(EntryType.EXPENSE, "Bus pass", "Transport", new BigDecimal("48.00"), start.plusDays(4))));
        return demo;
    }

    private EntryRequest normalize(EntryRequest request) {
        return new EntryRequest(request.type(), request.description().strip(), request.category().strip(),
                request.amount().setScale(2, RoundingMode.UNNECESSARY), request.date());
    }
}
