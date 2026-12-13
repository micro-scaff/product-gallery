/**
 * 验证商品金额在 JSON 和 SQL 之间的定点精度与可空语义。
 */
package models_test

import (
	"encoding/json"
	"testing"

	"product-gallery/models"
)

/**
 * TestMoneyRoundTrip 验证金额读写始终保持整数分并接受显式清空。
 * @param t Go 测试上下文。
 */
func TestMoneyRoundTrip(t *testing.T) {
	item := struct {
		Price *models.Money `json:"price"`
	}{}
	if err := json.Unmarshal([]byte(`{"price":99.90}`), &item); err != nil || item.Price == nil || *item.Price != 9990 {
		t.Fatalf("99.90 金额应精确记录为 9990 分，实际 %+v、%v", item.Price, err)
	}
	databaseValue, err := item.Price.Value()
	if err != nil || databaseValue != "99.90" {
		t.Fatalf("金额的 SQL 值为 %v、%v", databaseValue, err)
	}
	if err := item.Price.Scan([]byte("0.00")); err != nil || *item.Price != 0 {
		t.Fatal("零价应保留为有效金额")
	}
	output, err := json.Marshal(item)
	if err != nil || string(output) != `{"price":0.00}` {
		t.Fatalf("零价 JSON 为 %s、%v", output, err)
	}
	if err := json.Unmarshal([]byte(`{"price":null}`), &item); err != nil || item.Price != nil {
		t.Fatal("显式 null 应清空金额")
	}
	if err := json.Unmarshal([]byte(`{"price":0.001}`), &item); err == nil {
		t.Fatal("超过两位小数的输入应拒绝")
	}
	if err := json.Unmarshal([]byte(`{"price":10000000000}`), &item); err == nil {
		t.Fatal("超出数据库定点范围的输入应拒绝")
	}
}
