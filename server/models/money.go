/**
 * 使用整数分表示人民币金额并在 JSON 和 MySQL 间保持定点精度。
 */
package models

import (
	"database/sql/driver"
	"errors"
	"fmt"
	"math/big"
	"regexp"
	"strconv"
	"strings"
)

type Money int64

const MaxMoneyCents Money = 999999999999

var decimalNumber = regexp.MustCompile(`^[+-]?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$`)

/**
 * UnmarshalJSON 从 JSON 数字读取精确到分的金额。
 * @param raw 未经过浮点数转换的原始 JSON 字节。
 * @returns 不合法、超出金额范围或精度超出两位时返回错误。
 */
func (value *Money) UnmarshalJSON(raw []byte) error {
	return value.setDecimal(string(raw))
}

/**
 * MarshalJSON 将金额写为带两位小数的 JSON 数字。
 * @returns 金额的 JSON 字节及超出有效范围时的错误。
 */
func (value Money) MarshalJSON() ([]byte, error) {
	decimal, err := value.Value()
	if err != nil {
		return nil, err
	}
	return []byte(decimal.(string)), nil
}

/**
 * Scan 从数据库的 DECIMAL 文本读取金额。
 * @param raw MySQL 驱动传递的 DECIMAL 字符串或字节切片。
 * @returns 驱动数据无法精确表示为整数分时返回错误。
 */
func (value *Money) Scan(raw any) error {
	switch decimal := raw.(type) {
	case nil:
		*value = 0
		return nil
	case []byte:
		return value.setDecimal(string(decimal))
	case string:
		return value.setDecimal(decimal)
	default:
		return errors.New("无法读取商品定点金额")
	}
}

/**
 * Value 输出数据库 DECIMAL 使用的十进制字符串。
 * @returns 定点金额字符串及超出有效范围时的错误。
 */
func (value Money) Value() (driver.Value, error) {
	if value < 0 || value > MaxMoneyCents {
		return nil, errors.New("商品金额超出范围")
	}
	return fmt.Sprintf("%d.%02d", value/100, value%100), nil
}

/**
 * setDecimal 直接从原始十进制数字计算整数分。
 * @param decimal JSON 或数据库提供的金额文本。
 * @returns 无法准确转换为分时返回错误。
 */
func (value *Money) setDecimal(decimal string) error {
	invalid := errors.New("价格须为有效的非负金额且最多保留两位小数")
	if len(decimal) > 32 || !decimalNumber.MatchString(decimal) {
		return invalid
	}
	if offset := strings.IndexAny(decimal, "eE"); offset >= 0 {
		exponent, err := strconv.Atoi(decimal[offset+1:])
		if err != nil || exponent < -32 || exponent > 32 {
			return invalid
		}
	}
	exact, ok := new(big.Rat).SetString(decimal)
	if !ok {
		return invalid
	}
	exact.Mul(exact, big.NewRat(100, 1))
	if !exact.IsInt() || !exact.Num().IsInt64() {
		return invalid
	}
	cents := Money(exact.Num().Int64())
	if cents < 0 || cents > MaxMoneyCents {
		return invalid
	}
	*value = cents
	return nil
}
