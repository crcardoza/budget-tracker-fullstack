package dev.crcardoza.budget;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class BudgetRepository {
    private final JdbcTemplate jdbc;

    public BudgetRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<BudgetEntry> findMonth(YearMonth month) {
        return jdbc.query("""
                SELECT * FROM budget_transactions
                WHERE occurred_on >= ? AND occurred_on < ?
                ORDER BY occurred_on DESC, id DESC
                """, this::map, month.atDay(1), month.plusMonths(1).atDay(1));
    }

    public Optional<BudgetEntry> find(long id) {
        return jdbc.query("SELECT * FROM budget_transactions WHERE id = ?", this::map, id)
                .stream().findFirst();
    }

    public BudgetEntry insert(EntryRequest request) {
        Long id = jdbc.queryForObject("""
                SELECT id FROM FINAL TABLE (
                  INSERT INTO budget_transactions(entry_type, description, category, amount, occurred_on)
                  VALUES (?, ?, ?, ?, ?))
                """, Long.class, request.type().name(), request.description(), request.category(),
                request.amount(), request.date());
        return find(id).orElseThrow();
    }

    public boolean update(long id, EntryRequest request) {
        return jdbc.update("""
                UPDATE budget_transactions SET entry_type = ?, description = ?, category = ?,
                amount = ?, occurred_on = ? WHERE id = ?
                """, request.type().name(), request.description(), request.category(), request.amount(),
                request.date(), id) == 1;
    }

    public boolean delete(long id) {
        return jdbc.update("DELETE FROM budget_transactions WHERE id = ?", id) == 1;
    }

    public long count() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM budget_transactions", Long.class);
    }

    public void lockLedger() {
        jdbc.queryForObject("SELECT id FROM budget_write_lock WHERE id = 1 FOR UPDATE", Integer.class);
    }

    private BudgetEntry map(ResultSet row, int index) throws SQLException {
        return new BudgetEntry(row.getLong("id"), EntryType.valueOf(row.getString("entry_type")),
                row.getString("description"), row.getString("category"), row.getBigDecimal("amount"),
                row.getDate("occurred_on").toLocalDate());
    }
}
