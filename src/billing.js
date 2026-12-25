export function billingYearOptions(currentYear, selectedYear = currentYear) {
    const firstYear = Math.min(2026, currentYear);
    const lastYear = Math.max(2027, currentYear);
    return Array.from({ length: lastYear - firstYear + 1 }, (_, index) => {
        const year = firstYear + index;
        return `<option value="${year}"${year === selectedYear ? ' selected' : ''}>${year}</option>`;
    }).join('');
}
