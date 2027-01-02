@browser
Feature: Lunar Lander shows what each star takes
  While flying, a child sees the targets without reading: the speed turns green when it
  is safe and gold when it is gentle, and a star on the fuel tank marks the fuel to keep.

  Scenario: The star on the tank comes after a first landing, and goes out
    Given "Orbit", age 11, plays on the tablet
    When "Orbit" flies mission 1 on the tablet
    Then the fuel tank on the tablet has no star
    When "Orbit" goes back to the hub on the tablet
    And "Orbit" lands mission 1 on the tablet
    And "Orbit" goes back to the hub on the tablet
    And "Orbit" flies mission 1 on the tablet
    Then the fuel tank on the tablet has a lit star
    When "Orbit" holds the engine on the tablet until most of the fuel is gone
    Then the fuel tank on the tablet has a star that has gone out
